import type { FastifyInstance } from "fastify";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { transaction } from "../../core/database.ts";
import { notFound, parse } from "../../core/input.ts";
import { createRateLimiter, enforce } from "../../core/rate_limit.ts";
import type { AdminGuard } from "../admin_auth/index.ts";
import type { Identity } from "../anonymous_identity/index.ts";
import * as comments from "../comments/index.ts";
import { postStatusFor } from "../moderation/index.ts";
import * as posts from "../posts/index.ts";
import { describe } from "../review_context/index.ts";
import * as media from "../uploads/index.ts";
import type { ReportsSettings } from "./config.ts";
import * as repository from "./repository.ts";

// These jump the queue and are never treated as ordinary adult content.
const URGENT = ["child_safety", "intimate_image", "illegal"];

const target = { target_type: z.enum(["post", "comment"]), target_id: z.uuid() };
const report = z.strictObject({ ...target, category: z.enum([...URGENT, "adult", "harassment", "spam", "other"]) });
const decision = z.strictObject({ ...target, action: z.enum(["remove", "dismiss"]) });

export function reportRoutes(
  app: FastifyInstance,
  deps: { pool: Pool; identity: Identity; settings: ReportsSettings; admin: AdminGuard; preserveDays: number; max_tracked_clients: number;
    notify?: (event: { type: "post-new" | "post-changed" | "post-removed" | "comment-new"; id: string; postId?: string; nsfw?: boolean }) => void;
    invalidate?: () => void },
): void {
  const { pool, identity, settings, admin, preserveDays } = deps;
  const limiter = createRateLimiter({ limit: settings.per_hour, window_seconds: 3600, max_keys: deps.max_tracked_clients });
  // Per-address limiter: report floods from rotating cookies are still limited.
  const addresses = createRateLimiter({ limit: 20, window_seconds: 3600, max_keys: deps.max_tracked_clients });

  const load = (type: "post" | "comment", id: string) =>
    type === "post" ? posts.forModeration(pool, id) : comments.forModeration(pool, id);

  app.post("/api/v1/reports", async (request, reply) => {
    const input = parse(report, request.body);
    if (!(await load(input.target_type, input.target_id))) throw notFound();
    enforce(addresses, request.clientKey, reply);
    const visitor = await identity.ensure(request, reply);
    enforce(limiter, visitor.id, reply);
    const urgent = URGENT.includes(input.category);
    await transaction(pool, async (client) => {
      const added = await repository.insert(client, input, visitor.id, input.category, urgent);
      // Urgent reports hide the content once enough distinct reporters agree; a single
      // report can no longer empty the feed. Duplicate reporters are already ignored above.
      if (!added || !urgent || (await repository.wasDismissed(client, input))) return;
      const reporters = await repository.distinctReporters(client, input);
      if (reporters < settings.hide_after) return;
      if (input.target_type === "post") {
        await posts.hide(client, input.target_id);
        deps.invalidate?.();
        deps.notify?.({ type: "post-removed", id: input.target_id });
        return;
      }
      const postId = await comments.hide(client, input.target_id);
      if (postId) await posts.adjustReplies(client, postId, -1);
    });
    reply.code(201);
    return { received: true };
  });

  app.get("/api/v1/admin/reports", async (request) => {
    await admin(request);
    const { limit } = parse(z.object({ limit: z.coerce.number().int().min(1).max(1000).default(50) }), request.query);
    const items = await repository.queue(pool, limit);
    return {
      total: await repository.countOpen(pool),
      reports: await Promise.all(items.map(async (item) => ({ ...item, content: await describe(pool, item.target_type, item.target_id) }))),
    };
  });

  app.post("/api/v1/admin/decisions", async (request) => {
    await admin(request);
    const input = parse(decision, request.body);
    const content = await load(input.target_type, input.target_id);
    if (!content) throw notFound();
    const removing = input.action !== "dismiss";
    await transaction(pool, async (client) => {
      if (removing && input.target_type === "post") {
        await posts.remove(client, input.target_id, preserveDays);
        deps.invalidate?.();
        deps.notify?.({ type: "post-removed", id: input.target_id });
      }
      if (removing && input.target_type === "comment") {
        const removed = await comments.remove(client, input.target_id, preserveDays);
        if (removed?.counted) await posts.adjustReplies(client, removed.post_id, -1);
      }
      if (!removing && input.target_type === "post") {
        await posts.unhide(client, input.target_id, postStatusFor(await media.statusesFor(client, input.target_id)));
      }
      if (!removing && input.target_type === "comment") {
        const postId = await comments.unhide(client, input.target_id);
        if (postId) await posts.adjustReplies(client, postId, 1);
      }
      // The author may have deleted it meanwhile. A decision must not let the evidence vanish.
      if (content.deleted_at) {
        if (input.target_type === "post") await posts.keep(client, input.target_id, preserveDays);
        else await comments.keep(client, input.target_id, preserveDays);
      }
      await repository.close(client, input, removing ? "removed" : "dismissed");
    });
    return { done: true };
  });
}
