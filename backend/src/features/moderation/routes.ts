import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { idParam, notFound, parse } from "../../core/input.ts";
import type { AdminGuard } from "../admin_auth/index.ts";
import type { Moderation } from "./service.ts";

const decision = z.strictObject({ action: z.enum(["approve", "reject", "strike"]) });

export function moderationRoutes(
  app: FastifyInstance,
  deps: { moderation: Moderation; admin: AdminGuard; onRejected: (postId: string, strike: boolean) => Promise<void> },
): void {
  const { moderation, admin } = deps;

  app.get("/api/v1/admin/media", async (request) => {
    await admin(request);
    return { media: await moderation.reviewQueue() };
  });

  app.post("/api/v1/admin/media/:id", async (request) => {
    await admin(request);
    const id = idParam(request.params);
    const { action } = parse(decision, request.body);
    const postId = await moderation.decide(id, action === "approve", deps.onRejected, action === "strike");
    return { done: true, post: postId };
  });
}
