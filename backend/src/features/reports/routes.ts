import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { transaction } from "../../core/database.ts";
import { notFound, parse } from "../../core/input.ts";
import { createRateLimiter, enforce } from "../../core/rate_limit.ts";
import { requireAdmin } from "../admin_auth/index.ts";
import type { Identity } from "../anonymous_identity/index.ts";
import * as comments from "../comments/index.ts";
import * as posts from "../posts/index.ts";
import type { ReportsSettings } from "./config.ts";
import * as repository from "./repository.ts";

// These jump the queue and are never treated as ordinary adult content (SECURITY.md).
const URGENT = ["child_safety", "intimate_image", "illegal"];

const target = { target_type: z.enum(["post", "comment"]), target_id: z.uuid() };
const report = z.strictObject({ ...target, category: z.enum([...URGENT, "adult", "harassment", "spam", "other"]) });
const decision = z.strictObject({ ...target, action: z.enum(["remove", "dismiss"]) });

export function reportRoutes(
  app: FastifyInstance,
  deps: { pool: Pool; identity: Identity; settings: ReportsSettings; adminToken?: string; max_tracked_clients: number },
): void {
  const { pool, identity, settings, adminToken } = deps;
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

  if (!adminToken) return;

  app.get("/api/v1/admin/reports", async (request) => {
    requireAdmin(request, adminToken);
    const items = await repository.queue(pool);
    return { reports: await Promise.all(items.map(async (item) => ({ ...item, content: await load(item.target_type, item.target_id) }))) };
  });

  app.post("/api/v1/admin/decisions", async (request) => {
    requireAdmin(request, adminToken);
    const input = parse(decision, request.body);
    if (!(await load(input.target_type, input.target_id))) throw notFound();
    await transaction(pool, async (client) => {
      if (input.action === "remove" && input.target_type === "post") await posts.remove(client, input.target_id);
      if (input.action === "remove" && input.target_type === "comment") {
        const postId = await comments.remove(client, input.target_id);
        if (postId) await posts.count(client, ["general", "nsfw"], postId, "reply_count", -1);
      }
      await repository.close(client, input, input.action === "remove" ? "removed" : "dismissed");
    });
    request.log.info({ decision: input }, "admin decision");
    return { done: true };
  });
}
