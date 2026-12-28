import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Pool, PoolClient } from "pg";
import { transaction } from "../../core/database.ts";
import { idParam, notFound } from "../../core/input.ts";
import { createRateLimiter, enforce } from "../../core/rate_limit.ts";
import type { Identity } from "../anonymous_identity/index.ts";
import * as comments from "../comments/index.ts";
import * as posts from "../posts/index.ts";
import type { ReactionsSettings } from "./config.ts";
import * as repository from "./repository.ts";

export function reactionRoutes(
  app: FastifyInstance,
  deps: { pool: Pool; identity: Identity; settings: ReactionsSettings; max_tracked_clients: number; nsfwEnabled: boolean; publish: (target: "posts" | "comments", id: string, count: number) => void; invalidate?: () => void },
): void {
  const { pool, identity, settings, publish } = deps;
  const limiter = createRateLimiter({ limit: settings.per_minute, window_seconds: 60, max_keys: deps.max_tracked_clients });
  // Per-address limiter: a visitor who clears cookies still shares one address.
  const addresses = createRateLimiter({ limit: 120, window_seconds: 60, max_keys: deps.max_tracked_clients });

  // publish() is callable and also has .notify; routes keep calling it for likes.

  // Throws (and so rolls the like back) unless the target and its post are visible.
  async function apply(client: PoolClient, ratings: posts.Rating[], target: repository.Target, id: string, change: number): Promise<void> {
    if (target === "post") {
      if (!(await posts.count(client, ratings, id, "like_count", change))) throw notFound();
      return;
    }
    const postId = await comments.countLikes(client, id, change);
    if (!postId || !(await posts.find(client, ratings, postId))) throw notFound();
  }

  async function handle(target: repository.Target, liked: boolean, request: FastifyRequest, reply: FastifyReply) {
    const id = idParam(request.params);
    enforce(addresses, request.clientKey, reply);
    const visitor = await identity.ensure(request, reply);
    enforce(limiter, visitor.id, reply);
    const count = await transaction(pool, async (client) => {
      // The like row has a foreign key, so an unknown id is rejected here first.
      const change = await repository.setLike(client, target, id, visitor.id, liked).catch((error) => {
        throw error.code === "23503" ? notFound() : error;
      });
      await apply(client, posts.allowedRatings(request, deps.nsfwEnabled), target, id, change);
      return target === "post" ? posts.likeCount(client, id) : comments.likeCount(client, id);
    });
    // Sent only after the change is saved.
    deps.invalidate?.();
    publish(`${target}s`, id, count);
    return { liked, count };
  }

  for (const target of ["post", "comment"] as const) {
    const path = `/api/v1/${target}s/:id/like`;
    app.put(path, (request, reply) => handle(target, true, request, reply));
    app.delete(path, (request, reply) => handle(target, false, request, reply));
  }
}
