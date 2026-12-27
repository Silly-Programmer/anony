// Append-only record of what admins did. The only code that touches audit_log.
import type { Pool } from "pg";

export async function record(pool: Pool, admin: string, action: string, details: unknown): Promise<void> {
  await pool.query("INSERT INTO audit_log (admin, action, details) VALUES ($1, $2, $3)", [admin, action, JSON.stringify(details ?? {})]);
}

export async function recent(pool: Pool) {
  const result = await pool.query("SELECT admin, action, details, created_at FROM audit_log ORDER BY id DESC LIMIT 50");
  return result.rows;
}
