import { randomUUID, timingSafeEqual, createHash } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { AppError } from "../../core/errors.ts";
import { createRateLimiter } from "../../core/rate_limit.ts";
import type { ObjectStorage } from "../../core/storage.ts";
import type { Identity } from "../anonymous_identity/index.ts";

const upload = z.strictObject({ content_type: z.enum(["image/jpeg", "image/png", "image/webp"]), size: z.number().int().positive() });
const result = z.strictObject({ ok: z.boolean() });
const invalid = () => new AppError(400, "invalid_request", "That request is not valid.");
const missing = () => new AppError(404, "not_found", "Not found.");
const digest = (value: string) => createHash("sha256").update(value).digest();

export function uploadRoutes(app: FastifyInstance, options: {
  pool: Pool; identity: Identity; storage: ObjectStorage; workerToken: string;
  maxBytes: number; perHour: number; maxClients: number;
}): void {
  const { pool, identity, storage } = options;
  const limiter = createRateLimiter({ limit: options.perHour, window_seconds: 3600, max_keys: options.maxClients });
  const idOf = (request: FastifyRequest) => {
    const id = z.uuid().safeParse((request.params as { id?: string }).id);
    if (!id.success) throw missing();
    return id.data;
  };
  const onlyWorker = (request: FastifyRequest) => {
    if (!timingSafeEqual(digest(request.headers.authorization ?? ""), digest(`Bearer ${options.workerToken}`))) throw missing();
  };

  app.get("/api/v1/uploads/config", async () => ({ max_bytes: options.maxBytes }));

  app.post("/api/v1/uploads", async (request, reply) => {
    const body = upload.safeParse(request.body);
    if (!body.success || body.data.size > options.maxBytes) throw invalid();
    if (limiter.hit(request.clientKey) > 0) throw new AppError(429, "rate_limited", "Too many uploads. Please try later.");
    const visitor = await identity.ensure(request, reply);
    const id = randomUUID();
    const { content_type, size } = body.data;
    await pool.query("INSERT INTO media (id, owner_id, object_key, mime_type, byte_size) VALUES ($1,$2,$3,$4,$5)",
      [id, visitor.id, `quarantine/${id}`, content_type, size]);
    // Type and length are signed, so the link cannot be used for a bigger or different kind of file.
    return { id, upload_url: storage.signedUrl("PUT", `quarantine/${id}`, 300, { "content-type": content_type, "content-length": String(size) }) };
  });

  app.post("/api/v1/uploads/:id/complete", async (request, reply) => {
    const id = idOf(request);
    const visitor = await identity.ensure(request, reply);
    const owned = await pool.query("SELECT 1 FROM media WHERE id = $1 AND owner_id = $2", [id, visitor.id]);
    if (!owned.rowCount) throw missing();
    await pool.query("INSERT INTO moderation_jobs (media_id) VALUES ($1) ON CONFLICT (media_id) DO NOTHING", [id]);
    return { status: "quarantined" };
  });

  app.post("/api/v1/worker/claim", async (request) => {
    onlyWorker(request);
    const claimed = await pool.query<{ media_id: string }>(
      `UPDATE moderation_jobs SET attempts = attempts + 1, locked_until = now() + interval '5 minutes'
        WHERE id = (SELECT id FROM moderation_jobs
                     WHERE finished_at IS NULL AND attempts < 3 AND (locked_until IS NULL OR locked_until < now())
                     ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
        RETURNING media_id`);
    const id = claimed.rows[0]?.media_id;
    if (!id) return { job: null };
    const put = (key: string) => storage.signedUrl("PUT", key, 300, { "content-type": "image/webp" });
    return { job: { id, download_url: storage.signedUrl("GET", `quarantine/${id}`, 300), clean_url: put(`processed/${id}.webp`), thumbnail_url: put(`thumbs/${id}.webp`) } };
  });

  app.post("/api/v1/worker/jobs/:id/result", async (request) => {
    onlyWorker(request);
    const id = idOf(request);
    const body = result.safeParse(request.body);
    if (!body.success) throw invalid();
    // No classifier yet, so a processed image is only ever held. Nothing is approved in this phase.
    await pool.query("UPDATE media SET status = $2 WHERE id = $1 AND status = 'quarantined'", [id, body.data.ok ? "held" : "rejected"]);
    await pool.query("UPDATE moderation_jobs SET finished_at = now() WHERE media_id = $1", [id]);
    return { done: true };
  });
}
