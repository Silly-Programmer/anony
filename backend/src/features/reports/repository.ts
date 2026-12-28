// The only code that touches the reports table.
import type { Pool, PoolClient } from "pg";

export interface Target {
  target_type: "post" | "comment";
  target_id: string;
}

export async function insert(db: Pool | PoolClient, target: Target, reporterId: string, category: string, urgent: boolean): Promise<boolean> {
  const result = await db.query(
    `INSERT INTO reports (target_type, target_id, reporter_id, category, urgent) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT DO NOTHING`,
    [target.target_type, target.target_id, reporterId, category, urgent],
  );
  return result.rowCount === 1;
}

/** An admin has already looked at this and kept it, so another report must not hide it again. */
/** Number of distinct visitors who have reported this target. */
export async function distinctReporters(db: Pool | PoolClient, target: Target): Promise<number> {
  const result = await db.query<{ n: number }>(
    "SELECT count(DISTINCT reporter_id)::int AS n FROM reports WHERE target_type = $1 AND target_id = $2",
    [target.target_type, target.target_id],
  );
  return result.rows[0]?.n ?? 0;
}

export async function wasDismissed(db: PoolClient, target: Target): Promise<boolean> {
  const result = await db.query("SELECT 1 FROM reports WHERE target_type = $1 AND target_id = $2 AND state = 'dismissed' LIMIT 1", [
    target.target_type, target.target_id,
  ]);
  return result.rows.length > 0;
}

export async function queue(pool: Pool, limit: number) {
  const result = await pool.query<Target & { categories: string[]; urgent: boolean; reports: number; first_at: Date }>(
    `SELECT target_type, target_id, array_agg(DISTINCT category) AS categories, bool_or(urgent) AS urgent,
            count(*)::int AS reports, min(created_at) AS first_at
       FROM reports WHERE state = 'open' GROUP BY target_type, target_id
      ORDER BY bool_or(urgent) DESC, min(created_at) LIMIT $1`,
    [limit],
  );
  return result.rows;
}

export async function countOpen(pool: Pool): Promise<number> {
  const result = await pool.query("SELECT count(DISTINCT (target_type, target_id))::int AS n FROM reports WHERE state = 'open'");
  return result.rows[0].n;
}

export async function close(client: PoolClient, target: Target, state: "removed" | "dismissed"): Promise<void> {
  await client.query("UPDATE reports SET state = $3 WHERE target_type = $1 AND target_id = $2 AND state = 'open'", [
    target.target_type,
    target.target_id,
    state,
  ]);
}

/** Target ids that must be kept (an open report), and those a report led to removing. */
export async function flags(client: PoolClient, ids: string[]): Promise<{ open: Set<string>; removed: Set<string> }> {
  const { rows } = await client.query<{ target_id: string; open: boolean; removed: boolean }>(
    `SELECT target_id, bool_or(state = 'open') AS open, bool_or(state = 'removed') AS removed
       FROM reports WHERE target_id = ANY($1::uuid[]) GROUP BY target_id`,
    [ids],
  );
  return {
    open: new Set(rows.filter((row) => row.open).map((row) => row.target_id)),
    removed: new Set(rows.filter((row) => row.removed).map((row) => row.target_id)),
  };
}

export async function erase(client: PoolClient, targetIds: string[]): Promise<void> {
  await client.query("DELETE FROM reports WHERE target_id = ANY($1::uuid[])", [targetIds]);
}

export async function dismissed(pool: Pool, limit: number): Promise<Array<Target & { categories: string[] }>> {
  const result = await pool.query(
    `SELECT target_type, target_id, array_agg(DISTINCT category) AS categories
       FROM reports WHERE state = 'dismissed' GROUP BY target_type, target_id ORDER BY max(created_at) DESC LIMIT $1`,
    [limit],
  );
  return result.rows;
}

/** Possible evidence: an urgent report that is still open, or was upheld within the preservation period. */
export async function mustKeep(client: PoolClient, targetIds: string[], days: number): Promise<boolean> {
  const result = await client.query(
    `SELECT 1 FROM reports WHERE target_id = ANY($1::uuid[]) AND urgent
        AND (state = 'open' OR (state = 'removed' AND created_at > now() - make_interval(days => $2))) LIMIT 1`,
    [targetIds, days],
  );
  return result.rows.length > 0;
}
