import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { AppError } from "../../core/errors.ts";
import { idParam, notFound, parse, textSchema } from "../../core/input.ts";
import { createRateLimiter, enforce } from "../../core/rate_limit.ts";
import type { Identity } from "../anonymous_identity/index.ts";
import type { PostsSettings } from "./config.ts";
import * as repository from "./repository.ts";
import { postView } from "./service.ts";

export function postRoutes(
  app: FastifyInstance,
  deps: { pool: Pool; identity: Identity; settings: PostsSettings; max_tracked_clients: number },
): void {
  const { pool, identity, settings } = deps;
  const limiter = createRateLimiter({ limit: settings.per_10_minutes, window_seconds: 600, max_keys: deps.max_tracked_clients });
  const input = z.strictObject({ body: textSchema(settings.max_text_length) });

  app.post("/api/v1/posts", async (request, reply) => {
    // Validate first, so a bad request does not create an identity.
    const { body } = parse(input, request.body);
    const visitor = await identity.ensure(request, reply);
    enforce(limiter, visitor.id, reply);
    if (await repository.isRepeat(pool, visitor.id, body)) {
      throw new AppError(409, "duplicate", "You already posted this.");
    }
    reply.code(201);
    return postView(await repository.insert(pool, visitor.id, body), visitor, new Set());
  });

  app.delete("/api/v1/posts/:id", async (request, reply) => {
    const id = idParam(request.params);
    const visitor = await identity.identify(request, reply);
    // Same answer for "not yours" and "not there".
    if (!visitor || !(await repository.softDelete(pool, id, visitor.id))) throw notFound();
    return { deleted: true };
  });
}
