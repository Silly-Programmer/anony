// Append-only record of what admins did. The only code that touches audit_log.
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import type { AdminGuard } from "../admin_auth/index.ts";

export async function record(pool: Pool, admin: string, action: string, details: unknown): Promise<void> {
  await pool.query("INSERT INTO audit_log (admin, action, details) VALUES ($1, $2, $3)", [admin, action, JSON.stringify(details ?? {})]);
}

export async function recent(pool: Pool) {
  const result = await pool.query("SELECT admin, action, details, created_at FROM audit_log ORDER BY id DESC LIMIT 50");
  return result.rows;
}

export function auditRoutes(app: FastifyInstance, pool: Pool, admin: AdminGuard): void {
  app.get("/api/v1/admin/audit", async (request) => {
    await admin(request);
    return { entries: await recent(pool) };
  });
}
