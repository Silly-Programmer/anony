import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { idParam, notFound, parse } from "../../core/input.ts";
import { requireAdmin } from "../admin_auth/index.ts";
import type { Moderation } from "./service.ts";

const decision = z.strictObject({ action: z.enum(["approve", "reject"]) });

export function moderationRoutes(
  app: FastifyInstance,
  deps: { moderation: Moderation; adminToken?: string },
): void {
  const { moderation, adminToken } = deps;
  if (!adminToken) return;

  app.get("/api/v1/admin/media", async (request) => {
    requireAdmin(request, adminToken);
    return { media: await moderation.reviewQueue() };
  });

  app.post("/api/v1/admin/media/:id", async (request) => {
    requireAdmin(request, adminToken);
    const id = idParam(request.params);
    const { action } = parse(decision, request.body);
    await moderation.decide(id, action === "approve");
    request.log.info({ media: id, action }, "admin image decision");
    return { done: true };
  });
}
