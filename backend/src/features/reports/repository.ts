// The only code that touches the reports table.
import type { Pool, PoolClient } from "pg";

export interface Target {
  target_type: "post" | "comment";
  target_id: string;
}

export async function insert(pool: Pool, target: Target, reporterId: string, category: string, urgent: boolean): Promise<void> {
  await pool.query(
    `INSERT INTO reports (target_type, target_id, reporter_id, category, urgent) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT DO NOTHING`,
    [target.target_type, target.target_id, reporterId, category, urgent],
  );
}

export async function queue(pool: Pool): Promise<Array<Target & { categories: string[]; urgent: boolean; reports: number }>> {
  const result = await pool.query(
    `SELECT target_type, target_id, array_agg(DISTINCT category) AS categories, bool_or(urgent) AS urgent, count(*)::int AS reports
       FROM reports WHERE state = 'open' GROUP BY target_type, target_id
      ORDER BY bool_or(urgent) DESC, min(created_at) LIMIT 50`,
  );
  return result.rows;
}

export async function close(client: PoolClient, target: Target, state: "removed" | "dismissed"): Promise<void> {
  await client.query("UPDATE reports SET state = $3 WHERE target_type = $1 AND target_id = $2 AND state = 'open'", [
    target.target_type,
    target.target_id,
    state,
  ]);
}
