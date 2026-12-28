// Checks that run before every request: proxy trust, rate limit, cross-site protection.
import { createHash, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { ipKey } from "./client_ip.ts";
import type { Environment } from "./config.ts";
import { AppError } from "./errors.ts";
import { createRateLimiter } from "./rate_limit.ts";

export const securitySchema = z.strictObject({
  /** The website's origin, e.g. https://name.pages.dev. Writes from anywhere else are refused. */
  public_origin: z.union([z.literal(""), z.url()]),
  requests_per_minute: z.number().int().positive(),
  max_tracked_clients: z.number().int().positive(),
});

export type SecuritySettings = z.infer<typeof securitySchema>;

export interface SecurityOptions extends SecuritySettings {
  allow_lan?: boolean;
  /** Shared with the Pages Function. Empty means "no proxy" (local development). */
  proxy_secret: string;
  /** Production: refuse anything that skipped the proxy. */
  require_proxy: boolean;
}

/** Secrets come only from the environment. Production refuses to start without its protections. */
export function loadSecurity(
  settings: SecuritySettings,
  environment: Environment,
  vars: NodeJS.ProcessEnv,
): SecurityOptions {
  const secret = vars.PROXY_SECRET ?? "";
  const production = environment === "production";
  if (secret && secret.length < 32) throw new Error("PROXY_SECRET must be at least 32 characters");
  if (production && !secret) throw new Error("PROXY_SECRET must be set in production");
  const origin = settings.public_origin && new URL(settings.public_origin).origin;
  if (!origin) throw new Error("security.public_origin must be set (APP__SECURITY__PUBLIC_ORIGIN)");
  if (production && !origin.startsWith("https://")) throw new Error("security.public_origin must use https");
  return { ...settings, public_origin: origin, proxy_secret: secret, require_proxy: production, allow_lan: environment === "development" };
}

declare module "fastify" {
  interface FastifyRequest {
    /** Rate-limit and abuse key for the caller. Never log or return it. */
    clientKey: string;
  }
}

const digest = (value: string) => createHash("sha256").update(value).digest();

function fromProxy(request: FastifyRequest, secret: string): boolean {
  const given = request.headers["x-proxy-secret"];
  return secret !== "" && typeof given === "string" && timingSafeEqual(digest(given), digest(secret));
}

const PRIVATE_IP = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

/** The website's own origin; in development also private-network addresses on the same port. */
function allowedOrigin(origin: string | undefined, options: SecurityOptions): boolean {
  if (origin === options.public_origin) return true;
  if (!options.allow_lan || !origin || !URL.canParse(origin)) return false;
  const { protocol, hostname, port } = new URL(origin);
  return protocol === "http:" && port === new URL(options.public_origin).port && isIP(hostname) === 4 && PRIVATE_IP.test(hostname);
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function registerSecurity(app: FastifyInstance, options: SecurityOptions): void {
  const limiter = createRateLimiter({
    limit: options.requests_per_minute,
    window_seconds: 60,
    max_keys: options.max_tracked_clients,
  });
  app.decorateRequest("clientKey", "");

  app.addHook("onRequest", async (request, reply) => {
    // Hosting health checks reach the API directly and often.
    if (request.routeOptions.url === "/api/healthz") return;

    const trusted = fromProxy(request, options.proxy_secret);
    const forwarded = request.headers["x-client-ip"];
    const address = trusted && typeof forwarded === "string" && isIP(forwarded) ? forwarded : request.ip;
    request.clientKey = ipKey(address);

    if (options.require_proxy && !trusted) {
      throw new AppError(403, "forbidden", "This request is not allowed.");
    }

    // Reads are cheap: they hit the in-memory read cache and are not charged.
    // Writes, the SSE stream and admin calls still count, so a script hammering
    // writes is slowed down while a normal browsing session never is.
    const route = request.routeOptions.url ?? "";
    const isWrite = request.method !== "GET" && request.method !== "HEAD";
    const isAdmin = route.startsWith("/api/v1/admin/");
    const isStream = route === "/api/v1/reactions/stream";
    if (isWrite || isStream) {
      const cost = isAdmin ? 2 : isStream ? 0.1 : 1;
      const wait = limiter.hit(request.clientKey, cost);
      if (wait > 0) {
        reply.header("retry-after", wait);
        throw new AppError(429, "rate_limited", "Too many requests. Please wait and try again.");
      }
    }

    // Cross-site request forgery: another site cannot fake Origin, and cannot add
    // a custom header without a CORS permission that we never give.
    if (!SAFE_METHODS.has(request.method) && !request.is404) {
      if (!allowedOrigin(request.headers.origin, options) || request.headers["x-anon-request"] !== "1") {
        throw new AppError(403, "forbidden", "This request is not allowed.");
      }
    }
  });
}
