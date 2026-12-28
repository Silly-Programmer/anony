// The only code that touches the violations table.
import type { Pool, PoolClient } from "pg";

export interface Violation {
  id: string;
  target_type: "post" | "comment";
  target_id: string;
  reason: string;
  restorable: boolean;
  paused_until: Date | null;
  created_at: Date;
  reversed_at: Date | null;
  appeal_text: string | null;
  appeal_state: "open" | "accepted" | "rejected" | null;
}

export async function activeCount(client: PoolClient, visitorId: string, days: number): Promise<number> {
  // Held until the transaction ends, so two decisions cannot count the same total.
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [visitorId]);
  const result = await client.query(
    "SELECT count(*)::int AS n FROM violations WHERE visitor_id = $1 AND reversed_at IS NULL AND created_at > now() - make_interval(days => $2)",
    [visitorId, days],
  );
  return result.rows[0].n;
}

export async function insert(
  client: PoolClient,
  v: { visitorId: string; type: string; targetId: string; reason: string; restorable: boolean; hours: number },
): Promise<void> {
  await client.query(
    `INSERT INTO violations (visitor_id, target_type, target_id, reason, restorable, paused_until)
     VALUES ($1, $2, $3, $4, $5, CASE WHEN $6::int > 0 THEN now() + make_interval(hours => $6::int) END)
     ON CONFLICT (target_type, target_id) DO NOTHING`,
    [v.visitorId, v.type, v.targetId, v.reason, v.restorable, v.hours],
  );
}

export async function pausedUntil(pool: Pool, visitorId: string): Promise<Date | null> {
  const result = await pool.query(
    "SELECT max(paused_until) AS until FROM violations WHERE visitor_id = $1 AND reversed_at IS NULL AND paused_until > now()",
    [visitorId],
  );
  return result.rows[0].until;
}

export async function forVisitor(pool: Pool, visitorId: string, days: number): Promise<Violation[]> {
  const result = await pool.query<Violation>(
    "SELECT * FROM violations WHERE visitor_id = $1 AND created_at > now() - make_interval(days => $2) ORDER BY created_at DESC",
    [visitorId, days],
  );
  return result.rows;
}

export async function appeal(pool: Pool, id: string, visitorId: string, text: string): Promise<boolean> {
  const result = await pool.query(
    `UPDATE violations SET appeal_text = $3, appealed_at = now(), appeal_state = 'open'
      WHERE id = $1 AND visitor_id = $2 AND appeal_state IS NULL AND reversed_at IS NULL`,
    [id, visitorId, text],
  );
  return result.rowCount === 1;
}

/** Open appeals, then active strikes, for the admin screen. Visitor ids are not returned. */
export async function forAdmin(pool: Pool): Promise<Violation[]> {
  const result = await pool.query<Violation>(
    `SELECT id, target_type, target_id, reason, restorable, paused_until, created_at, reversed_at, appeal_text, appeal_state
       FROM violations WHERE reversed_at IS NULL ORDER BY (appeal_state = 'open') IS TRUE DESC, created_at DESC LIMIT 50`,
  );
  return result.rows;
}

export async function close(client: PoolClient, id: string, accept: boolean): Promise<Violation | null> {
  const result = await client.query<Violation>(
    `UPDATE violations SET reversed_at = CASE WHEN $2 THEN now() END,
            appeal_state = CASE WHEN appeal_state = 'open' THEN CASE WHEN $2 THEN 'accepted' ELSE 'rejected' END ELSE appeal_state END
      WHERE id = $1 AND reversed_at IS NULL RETURNING *`,
    [id, accept],
  );
  return result.rows[0] ?? null;
}

export async function openAppeals(pool: Pool): Promise<number> {
  return (await pool.query("SELECT count(*)::int AS n FROM violations WHERE appeal_state = 'open' AND reversed_at IS NULL")).rows[0].n;
}

/** Visitors paused right now, by a strike or by hand. */
export async function activePauses(pool: Pool): Promise<number> {
  const result = await pool.query(
    `SELECT count(*)::int AS n FROM (
       SELECT visitor_id FROM violations WHERE reversed_at IS NULL AND paused_until > now()
       UNION SELECT visitor_id FROM pauses WHERE lifted_at IS NULL AND until > now()) AS paused`,
  );
  return result.rows[0].n;
}

export async function eraseStrikes(client: PoolClient, targetIds: string[]): Promise<void> {
  await client.query("DELETE FROM violations WHERE target_id = ANY($1::uuid[])", [targetIds]);
}
