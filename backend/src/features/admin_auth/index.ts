// Admin sign-in: password (Argon2id) plus a one-time code, then a short session cookie.
import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { AppError } from "../../core/errors.ts";
import { parse } from "../../core/input.ts";
import { createRateLimiter, enforce } from "../../core/rate_limit.ts";
import * as repository from "./repository.ts";
import { base32, matchStep } from "./totp.ts";

export const adminSchema = z.strictObject({
  session_minutes: z.number().int().min(5).max(720),
  logins_per_15_minutes: z.number().int().positive(),
});

/** Creates or resets an admin and returns what an authenticator app needs. */
export async function createAdmin(pool: Pool, username: string, password: string): Promise<{ secret: string; uri: string }> {
  if (password.length < 12) throw new Error("The password needs at least 12 characters.");
  const secret = randomBytes(20);
  await repository.saveAdmin(pool, username, await hash(password), secret);
  const text = base32(secret);
  return { secret: text, uri: `otpauth://totp/Anonymous:${encodeURIComponent(username)}?secret=${text}&issuer=Anonymous` };
}

/** Returns the admin's name, or answers 401 so the screen can ask for a new sign-in. */
export type AdminGuard = (request: FastifyRequest) => Promise<string>;

export function adminAuth(
  app: FastifyInstance,
  deps: {
    pool: Pool; settings: z.infer<typeof adminSchema>; secure: boolean; max_tracked_clients: number;
    /** Called before any admin change, so nothing happens without a record. */
    audit: (request: FastifyRequest, admin: string, action: string, details: unknown) => Promise<void>;
  },
): AdminGuard {
  const { pool, settings, secure } = deps;
  const name = secure ? "__Host-admin" : "admin";
  const limiter = createRateLimiter({ limit: settings.logins_per_15_minutes, window_seconds: 900, max_keys: deps.max_tracked_clients });
  // Per-address limiter on sign-in attempts, so clearing cookies does not reset it.
  const addresses = createRateLimiter({ limit: 10, window_seconds: 900, max_keys: deps.max_tracked_clients });
  // Per-address limiter on authenticated admin writes (any POST/PUT/DELETE in the guard).
  const writes = createRateLimiter({ limit: 60, window_seconds: 60, max_keys: deps.max_tracked_clients });
  const digest = (token: string) => createHash("sha256").update(token).digest();
  const cookie = (value: string, age: number) =>
    `${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? "; Secure" : ""}`;
  const token = (request: FastifyRequest) =>
    new RegExp(`(?:^|;\\s*)${name}=([\\w-]+)`).exec(request.headers.cookie ?? "")?.[1];
  const login = z.strictObject({ username: z.string().max(64), password: z.string().max(200), code: z.string().max(12) });
  // Compared against when the name is unknown, so both cases take as long.
  const decoy = hash(randomBytes(16).toString("hex"));

  app.post("/api/v1/admin/session", async (request, reply) => {
    enforce(addresses, request.clientKey, reply);
    enforce(limiter, request.clientKey, reply);
    const input = parse(login, request.body);
    const admin = await repository.findAdmin(pool, input.username);
    const passwordOk = await verify(admin?.password_hash ?? (await decoy), input.password);
    const step = admin && passwordOk ? matchStep(admin.totp_secret, input.code) : null;
    if (!admin || step === null || !(await repository.useStep(pool, admin.id, step))) {
      throw new AppError(401, "bad_login", "That name, password or code is not right.");
    }
    const value = randomBytes(32).toString("base64url");
    await repository.addSession(pool, digest(value), admin.id, settings.session_minutes);
    await deps.audit(request, input.username, "sign in", {});
    reply.header("set-cookie", cookie(value, settings.session_minutes * 60));
    return { signed_in: true };
  });

  app.delete("/api/v1/admin/session", async (request, reply) => {
    const value = token(request);
    if (value) await repository.endSession(pool, digest(value));
    reply.header("set-cookie", cookie("", 0));
    return { signed_in: false };
  });

  return async (request) => {
    const value = token(request);
    const admin = value && (await repository.sessionUser(pool, digest(value)));
    if (!admin) throw new AppError(401, "signed_out", "Your session has ended. Sign in again.");
    if (request.method !== "GET") {
      // Address limiter on authenticated admin writes.
      const wait = writes.hit(request.clientKey);
      if (wait > 0) {
        throw new AppError(429, "rate_limited", "Too many admin actions. Please wait and try again.");
      }
      await deps.audit(request, admin, `${request.method} ${request.routeOptions.url}`, { ...(request.params as object), ...(request.body as object) });
    }
    return admin;
  };
}
