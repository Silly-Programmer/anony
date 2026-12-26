import type { FastifyReply, FastifyRequest } from "fastify";
import type { Pool } from "pg";
import { AppError } from "../../core/errors.ts";
import { createRateLimiter } from "../../core/rate_limit.ts";
import type { IdentitySecrets, IdentitySettings } from "./config.ts";
import { readCookie, writeCookie, type CookieOptions } from "./cookie.ts";
import * as repository from "./repository.ts";
import { createToken, hashIp, verifyToken } from "./token.ts";

/** For server code only: the id is never sent to any browser. */
export interface Visitor {
  id: string;
  expiresAt: Date;
}

export interface Identity {
  /** The caller's identity, or null. Never creates one. Renews one that is in use. */
  identify(request: FastifyRequest, reply: FastifyReply): Promise<Visitor | null>;
  /** For writes: the caller's identity, creating it on first use. */
  ensure(request: FastifyRequest, reply: FastifyReply): Promise<Visitor>;
  /** Revokes the token on the server and removes the cookie. */
  forget(request: FastifyRequest, reply: FastifyReply): Promise<void>;
}

const DAY_MS = 86_400_000;

export function createIdentity(options: {
  pool: Pool;
  settings: IdentitySettings;
  secrets: IdentitySecrets;
  cookie: CookieOptions;
  max_tracked_clients: number;
}): Identity {
  const { pool, settings, secrets, cookie } = options;
  const lifetime = settings.token_expiry_days * 86_400;
  const creations = createRateLimiter({
    limit: settings.new_identities_per_ip_per_hour,
    window_seconds: 3600,
    max_keys: options.max_tracked_clients,
  });
  let lastPurge = 0;

  // Runs after a write, when the database is already awake. A timer would wake Neon for nothing.
  async function purgeDaily(request: FastifyRequest): Promise<void> {
    if (Date.now() - lastPurge < DAY_MS) return;
    lastPurge = Date.now();
    await repository.purge(pool, settings.ip_signal_retention_days).catch((error) => {
      request.log.warn({ err: error }, "identity cleanup failed");
    });
  }

  async function identify(request: FastifyRequest, reply: FastifyReply): Promise<Visitor | null> {
    const value = readCookie(request, cookie);
    if (value === undefined) return null;
    const token = verifyToken(value, secrets);
    const row = token && (await repository.findActive(pool, token.hash, settings.renew_after_hours));
    if (!token || !row) {
      writeCookie(reply, cookie, "", 0);
      return null;
    }

    let expiresAt = row.expires_at;
    if (row.renewal_due || token.outdated) {
      const renewed = await repository.renew(pool, row.id, hashIp(request.clientKey, secrets), settings.token_expiry_days);
      if (renewed) {
        expiresAt = renewed;
        writeCookie(reply, cookie, token.current, lifetime);
        await purgeDaily(request);
      }
    }
    return { id: row.id, expiresAt };
  }

  return {
    identify,
    async ensure(request, reply) {
      const existing = await identify(request, reply);
      if (existing) return existing;

      const wait = creations.hit(request.clientKey);
      if (wait > 0) {
        reply.header("retry-after", wait);
        throw new AppError(429, "rate_limited", "Too many new visitors from your network. Please try later.");
      }
      const { token, hash } = createToken(secrets);
      const row = await repository.insertVisitor(pool, hash, hashIp(request.clientKey, secrets), settings.token_expiry_days);
      writeCookie(reply, cookie, token, lifetime);
      await purgeDaily(request);
      return { id: row.id, expiresAt: row.expires_at };
    },
    async forget(request, reply) {
      const token = verifyToken(readCookie(request, cookie) ?? "", secrets);
      if (token) await repository.expire(pool, token.hash);
      writeCookie(reply, cookie, "", 0);
    },
  };
}
