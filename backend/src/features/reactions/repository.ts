// The only code that touches the like tables.
import type { Pool, PoolClient } from "pg";

export type Target = "post" | "comment";

/** Returns the change to the like counter: 1, -1 or 0 when nothing changed. */
export async function setLike(client: PoolClient, target: Target, id: string, visitorId: string, liked: boolean): Promise<number> {
  const sql = liked
    ? `INSERT INTO ${target}_likes (${target}_id, visitor_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`
    : `DELETE FROM ${target}_likes WHERE ${target}_id = $1 AND visitor_id = $2`;
  const changed = (await client.query(sql, [id, visitorId])).rowCount ?? 0;
  return liked ? changed : -changed;
}

export async function likedIds(pool: Pool, target: Target, visitorId: string | undefined, ids: string[]): Promise<Set<string>> {
  if (!visitorId || ids.length === 0) return new Set();
  const result = await pool.query(
    `SELECT ${target}_id AS id FROM ${target}_likes WHERE visitor_id = $1 AND ${target}_id = ANY($2::uuid[])`,
    [visitorId, ids],
  );
  return new Set(result.rows.map((row) => row.id));
}
