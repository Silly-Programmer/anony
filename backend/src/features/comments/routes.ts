import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { transaction } from "../../core/database.ts";
import { AppError } from "../../core/errors.ts";
import { idParam, notFound, parse, textSchema } from "../../core/input.ts";
import { createRateLimiter, enforce } from "../../core/rate_limit.ts";
import type { Identity } from "../anonymous_identity/index.ts";
import * as posts from "../posts/index.ts";
import type { CommentsSettings } from "./config.ts";
import * as repository from "./repository.ts";
import { commentView } from "./service.ts";

export function commentRoutes(
  app: FastifyInstance,
  deps: { pool: Pool; identity: Identity; settings: CommentsSettings; max_tracked_clients: number; nsfwEnabled: boolean;
    notify?: (event: { type: "post-new" | "post-changed" | "post-removed" | "comment-new"; id: string; postId?: string; nsfw?: boolean }) => void;
    invalidate?: () => void },
): void {
  const { pool, identity, settings } = deps;
  const limiter = createRateLimiter({ limit: settings.per_10_minutes, window_seconds: 600, max_keys: deps.max_tracked_clients });
  // A second limit per address, so clearing cookies does not reset it.
  const addresses = createRateLimiter({ limit: settings.per_address_per_10_minutes, window_seconds: 600, max_keys: deps.max_tracked_clients });
  const input = z.strictObject({ body: textSchema(settings.max_text_length), parent_id: z.uuid().optional() });

  app.post("/api/v1/posts/:id/comments", async (request, reply) => {
    const postId = idParam(request.params);
    const { body, parent_id } = parse(input, request.body);
    enforce(addresses, request.clientKey, reply);
    const visitor = await identity.ensure(request, reply);
    enforce(limiter, visitor.id, reply);

    const row = await transaction(pool, async (client) => {
      // Updating the post first locks it, so the checks below cannot race.
      const ratings = posts.allowedRatings(request, deps.nsfwEnabled);
      if (!(await posts.count(client, ratings, postId, "reply_count", 1))) throw notFound();
      const post = (await posts.find(client, ratings, postId))!;
      let depth = 0;
      if (parent_id) {
        const parent = await repository.depthOf(client, postId, parent_id);
        if (parent === null) throw notFound();
        depth = parent + 1;
      }
      if (depth > settings.max_depth) throw new AppError(400, "bad_request", "Replies cannot be nested any deeper.");
      if ((await repository.total(client, postId)) >= settings.max_per_post) {
        throw new AppError(409, "thread_full", "This thread is full.");
      }
      const used = await repository.names(client, postId);
      const name =
        post.author_id === visitor.id
          ? post.author_name
          : (used.find((entry) => entry.author_id === visitor.id)?.author_name ??
            posts.randomName(new Set([post.author_name, ...used.map((entry) => entry.author_name)])));
      const inserted = await repository.insert(client, { postId, parentId: parent_id ?? null, depth, authorId: visitor.id, name, body });
      return { inserted, postAuthor: post.author_id };
    });
    deps.invalidate?.();
    deps.notify?.({ type: "comment-new", id: row.inserted.id, postId });
    reply.code(201);
    return commentView(row.inserted, visitor, new Set(), row.postAuthor);
  });

  app.delete("/api/v1/comments/:id", async (request, reply) => {
    const id = idParam(request.params);
    const visitor = await identity.identify(request, reply);
    if (!visitor) throw notFound();
    await transaction(pool, async (client) => {
      const postId = await repository.softDelete(client, id, visitor.id);
      if (!postId) throw notFound();
      await posts.adjustReplies(client, postId, -1);
    });
    return { deleted: true };
  });
}
