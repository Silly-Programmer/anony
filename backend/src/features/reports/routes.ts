import type { FastifyInstance } from "fastify";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { transaction } from "../../core/database.ts";
import { notFound, parse } from "../../core/input.ts";
import { createRateLimiter, enforce } from "../../core/rate_limit.ts";
import type { AdminGuard } from "../admin_auth/index.ts";
import type { Identity } from "../anonymous_identity/index.ts";
import * as comments from "../comments/index.ts";
import * as posts from "../posts/index.ts";
import type { ReportsSettings } from "./config.ts";
import * as repository from "./repository.ts";

// These jump the queue and are never treated as ordinary adult content (SECURITY.md).
const URGENT = ["child_safety", "intimate_image", "illegal"];

const target = { target_type: z.enum(["post", "comment"]), target_id: z.uuid() };
const report = z.strictObject({ ...target, category: z.enum([...URGENT, "adult", "harassment", "spam", "other"]) });
const decision = z.strictObject({ ...target, action: z.enum(["remove", "strike", "dismiss"]) });

export function reportRoutes(
  app: FastifyInstance,
  deps: { pool: Pool; identity: Identity; settings: ReportsSettings; admin: AdminGuard; preserveDays: number;
    strike: (client: PoolClient, v: { visitorId: string; type: "post" | "comment"; targetId: string; reason: string; restorable: boolean }) => Promise<void>; max_tracked_clients: number },
): void {
  const { pool, identity, settings, admin, preserveDays } = deps;
  const limiter = createRateLimiter({ limit: settings.per_hour, window_seconds: 3600, max_keys: deps.max_tracked_clients });

  const load = (type: "post" | "comment", id: string) =>
    type === "post" ? posts.forModeration(pool, id) : comments.forModeration(pool, id);

  app.post("/api/v1/reports", async (request, reply) => {
    const input = parse(report, request.body);
    if (!(await load(input.target_type, input.target_id))) throw notFound();
    const visitor = await identity.ensure(request, reply);
    enforce(limiter, visitor.id, reply);
    await repository.insert(pool, input, visitor.id, input.category, URGENT.includes(input.category));
    reply.code(201);
    return { received: true };
  });

  app.get("/api/v1/admin/reports", async (request) => {
    await admin(request);
    const items = await repository.queue(pool);
    return {
      reports: await Promise.all(
        items.map(async (item) => {
          const content = await load(item.target_type, item.target_id);
          return { ...item, content: content && { body: content.body, status: content.status } };
        }),
      ),
    };
  });

  app.post("/api/v1/admin/decisions", async (request) => {
    await admin(request);
    const input = parse(decision, request.body);
    const content = await load(input.target_type, input.target_id);
    if (!content) throw notFound();
    const removing = input.action !== "dismiss";
    await transaction(pool, async (client) => {
      if (removing && input.target_type === "post") await posts.remove(client, input.target_id, preserveDays);
      if (removing && input.target_type === "comment") {
        const postId = await comments.remove(client, input.target_id, preserveDays);
        if (postId) await posts.count(client, ["general", "nsfw"], postId, "reply_count", -1);
      }
      if (input.action === "strike" && content.author_id) {
        await deps.strike(client, {
          visitorId: content.author_id, type: input.target_type, targetId: input.target_id,
          reason: "Reported content that broke the rules", restorable: true,
        });
      }
      await repository.close(client, input, removing ? "removed" : "dismissed");
    });
    return { done: true };
  });
}
