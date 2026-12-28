// Pauses given by hand, without a strike. The only code that touches the pauses table.
import type { Pool } from "pg";

export async function add(pool: Pool, visitorId: string, type: string, targetId: string, hours: number): Promise<void> {
  await pool.query(
    "INSERT INTO pauses (visitor_id, target_type, target_id, until) VALUES ($1, $2, $3, now() + make_interval(hours => $4))",
    [visitorId, type, targetId, hours],
  );
}

export async function until(pool: Pool, visitorId: string): Promise<Date | null> {
  const result = await pool.query("SELECT max(until) AS until FROM pauses WHERE visitor_id = $1 AND lifted_at IS NULL AND until > now()", [visitorId]);
  return result.rows[0].until;
}

export async function active(pool: Pool) {
  const result = await pool.query(
    "SELECT id, target_type, target_id, until FROM pauses WHERE lifted_at IS NULL AND until > now() ORDER BY until LIMIT 100",
  );
  return result.rows;
}

export async function lift(pool: Pool, id: string): Promise<boolean> {
  return (await pool.query("UPDATE pauses SET lifted_at = now() WHERE id = $1 AND lifted_at IS NULL", [id])).rowCount === 1;
}
