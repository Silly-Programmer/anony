import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { idParam, notFound, parse } from "../../core/input.ts";
import { requireAdmin } from "../admin_auth/index.ts";
import type { Moderation } from "./service.ts";

const result = z.discriminatedUnion("ok", [
  z.strictObject({
    ok: z.literal(true), lease: z.uuid(), explicit: z.number().min(0).max(1), adult: z.number().min(0).max(1), model: z.string().max(100),
    width: z.number().int().positive(), height: z.number().int().positive(),
  }),
  z.strictObject({ ok: z.literal(false), lease: z.uuid(), reason: z.enum(["invalid_image", "error"]) }),
]);
const decision = z.strictObject({ action: z.enum(["approve", "reject"]) });
const digest = (value: string) => createHash("sha256").update(value).digest();

export function moderationRoutes(
  app: FastifyInstance,
  deps: { moderation: Moderation; workerToken: string; adminToken?: string },
): void {
  const { moderation, workerToken, adminToken } = deps;
  const onlyWorker = (request: FastifyRequest) => {
    if (!timingSafeEqual(digest(request.headers.authorization ?? ""), digest(`Bearer ${workerToken}`))) throw notFound();
  };

  app.post("/api/v1/worker/claim", async (request) => {
    onlyWorker(request);
    return { job: await moderation.claim() };
  });

  app.post("/api/v1/worker/jobs/:id/result", async (request) => {
    onlyWorker(request);
    await moderation.complete(idParam(request.params), parse(result, request.body));
    return { done: true };
  });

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
