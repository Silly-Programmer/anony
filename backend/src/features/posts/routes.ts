import type { FastifyInstance } from "fastify";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { transaction } from "../../core/database.ts";
import { AppError } from "../../core/errors.ts";
import { idParam, notFound, parse, textSchema } from "../../core/input.ts";
import { createRateLimiter, enforce } from "../../core/rate_limit.ts";
import type { Identity } from "../anonymous_identity/index.ts";
import type { Uploads } from "../uploads/index.ts";
import type { PostsSettings } from "./config.ts";
import { randomName } from "./names.ts";
import * as repository from "./repository.ts";
import { postView } from "./service.ts";

/** What happens to attached images. Supplied by app.ts, so posts does not depend on moderation. */
export interface ImageQueue {
  enqueue(client: PoolClient, mediaIds: string[]): Promise<void>;
  /** Called after the transaction commits. */
  wake(): void;
}

export function postRoutes(
  app: FastifyInstance,
  deps: {
    pool: Pool; identity: Identity; settings: PostsSettings; max_tracked_clients: number;
    nsfwEnabled: boolean; uploads?: Uploads; queue?: ImageQueue;
    notify?: (event: { type: "post-new" | "post-changed" | "post-removed" | "comment-new"; id: string; postId?: string; nsfw?: boolean }) => void;
    invalidate?: () => void;
  },
): void {
  const { pool, identity, settings, uploads } = deps;
  const limiter = createRateLimiter({ limit: settings.per_10_minutes, window_seconds: 600, max_keys: deps.max_tracked_clients });
  // A second limit per address, so clearing cookies does not reset it.
  const addresses = createRateLimiter({ limit: settings.per_address_per_10_minutes, window_seconds: 600, max_keys: deps.max_tracked_clients });
  const maxImages = uploads?.maxImages ?? 0;
  const input = z.strictObject({
    body: z.string().default(""),
    rating: z.enum(["general", "nsfw"]).default("general"),
    media_ids: z.array(z.uuid()).max(maxImages, `A post can have at most ${maxImages} images.`).default([]),
    /** Which of those images stay blurred until tapped. */
    spoiler_ids: z.array(z.uuid()).max(maxImages).default([]),
  });

  app.post("/api/v1/posts", async (request, reply) => {
    // Validate first, so a bad request does not create an identity.
    const raw = parse(input, request.body);
    const mediaIds = [...new Set(raw.media_ids)];
    const body = mediaIds.length && !raw.body.trim() ? "" : parse(textSchema(settings.max_text_length), raw.body);
    if (raw.rating === "nsfw" && !deps.nsfwEnabled) throw new AppError(400, "bad_request", "The sensitive section is switched off.");

    enforce(addresses, request.clientKey, reply);

    const visitor = await identity.ensure(request, reply);
    enforce(limiter, visitor.id, reply);
    if (body && !mediaIds.length && (await repository.isRepeat(pool, visitor.id, body))) {
      throw new AppError(409, "duplicate", "You already posted this.");
    }

    const row = await transaction(pool, async (client) => {
      const post = await repository.insert(client, {
        authorId: visitor.id, name: randomName(), body, rating: raw.rating,
        // Images are never public before they have been checked.
        status: mediaIds.length ? "pending" : "published",
      });
      if (mediaIds.length) {
        await uploads!.attach(client, mediaIds, visitor.id, post.id, raw.spoiler_ids);
        await deps.queue?.enqueue(client, mediaIds);
      }
      return post;
    });
    if (mediaIds.length) deps.queue?.wake();
    // Let open feeds show it without polling. Image posts stay hidden until checked.
    deps.invalidate?.();
    if (!mediaIds.length) deps.notify?.({ type: "post-new", id: row.id, nsfw: row.rating === "nsfw" });
    reply.code(201);
    return postView(row, visitor, new Set());
  });

  app.delete("/api/v1/posts/:id", async (request, reply) => {
    const id = idParam(request.params);
    const visitor = await identity.identify(request, reply);
    // Same answer for "not yours" and "not there".
    if (!visitor || !(await repository.softDelete(pool, id, visitor.id))) throw notFound();
    deps.invalidate?.();
    deps.notify?.({ type: "post-removed", id });
    return { deleted: true };
  });
}
