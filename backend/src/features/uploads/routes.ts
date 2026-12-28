import type { FastifyInstance } from "fastify";
import { AppError } from "../../core/errors.ts";
import { createRateLimiter, enforce } from "../../core/rate_limit.ts";
import type { Identity } from "../anonymous_identity/index.ts";
import type { Uploads } from "./service.ts";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * The browser sends the image to the API, which checks it and stores it. No bucket CORS rules are
 * needed, and nothing reaches storage without passing these checks.
 */
export function uploadRoutes(
  app: FastifyInstance,
  deps: { identity: Identity; uploads: Uploads; perHour: number; maxClients: number },
): void {
  const { identity, uploads } = deps;
  const limiter = createRateLimiter({ limit: deps.perHour, window_seconds: 3600, max_keys: deps.maxClients });
  // Per-address limiter: upload spam across rotating identities is still capped.
  const addresses = createRateLimiter({ limit: 40, window_seconds: 3600, max_keys: deps.maxClients });

  app.addContentTypeParser(TYPES, { parseAs: "buffer" }, (_request, body, done) => done(null, body));

  app.post("/api/v1/uploads", { bodyLimit: uploads.maxBytes }, async (request, reply) => {
    if (!Buffer.isBuffer(request.body)) throw new AppError(400, "bad_request", "Only JPEG, PNG and WebP images are accepted.");
    enforce(addresses, request.clientKey, reply);
    const visitor = await identity.ensure(request, reply);
    enforce(limiter, visitor.id, reply);
    reply.code(201);
    return { id: await uploads.store(visitor.id, request.body) };
  });
}
