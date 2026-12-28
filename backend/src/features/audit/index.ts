// Append-only record of what admins did. The only code that touches audit_log.
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Pool } from "pg";
import type { AdminGuard } from "../admin_auth/index.ts";

const pending = new WeakMap<FastifyRequest, string>();

/** Written before the action runs. Its outcome is filled in when the response goes out. */
export async function record(pool: Pool, request: FastifyRequest, admin: string, action: string, details: unknown): Promise<void> {
  const result = await pool.query("INSERT INTO audit_log (admin, action, details) VALUES ($1, $2, $3) RETURNING id", [
    admin, action, JSON.stringify(details ?? {}),
  ]);
  pending.set(request, result.rows[0].id);
}

export async function recent(pool: Pool, limit: number) {
  const result = await pool.query("SELECT id, admin, action, details, status, created_at FROM audit_log ORDER BY id DESC LIMIT $1", [limit]);
  return result.rows;
}

/** Call before the other admin routes are registered, so outcomes are recorded for them. */
export function auditRoutes(app: FastifyInstance, pool: Pool, admin: AdminGuard): void {
  app.addHook("onResponse", async (request, reply) => {
    const id = pending.get(request);
    // A sign-in is only recorded once it has succeeded.
    const status = request.routeOptions.url === "/api/v1/admin/session" ? 200 : reply.statusCode;
    if (id) await pool.query("UPDATE audit_log SET status = $2 WHERE id = $1", [id, status]);
  });
  app.get("/api/v1/admin/audit", async (request) => {
    await admin(request);
    const limit = Math.min(Number((request.query as { limit?: string }).limit) || 100, 1000);
    return { entries: await recent(pool, Math.max(1, Math.floor(limit))) };
  });
}
