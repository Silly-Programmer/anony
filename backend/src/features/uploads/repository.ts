// The only code that touches the media table.
import type { Pool, PoolClient } from "pg";

export type MediaStatus = "quarantined" | "approved" | "held" | "rejected";

export interface MediaRow {
  id: string;
  post_id: string | null;
  status: MediaStatus;
  width: number | null;
  height: number | null;
}

export async function insert(pool: Pool, id: string, ownerId: string, key: string, mime: string, size: number): Promise<void> {
  await pool.query("INSERT INTO media (id, owner_id, object_key, mime_type, byte_size) VALUES ($1, $2, $3, $4, $5)", [
    id, ownerId, key, mime, size,
  ]);
}

/** Links the owner's unused uploads to a post, in the order given. Returns how many matched. */
export async function attach(client: PoolClient, ids: string[], ownerId: string, postId: string): Promise<number> {
  const result = await client.query(
    `UPDATE media SET post_id = $3, position = array_position($1::uuid[], id)
      WHERE id = ANY($1::uuid[]) AND owner_id = $2 AND post_id IS NULL AND status = 'quarantined'`,
    [ids, ownerId, postId],
  );
  return result.rowCount ?? 0;
}

export async function approvedFor(pool: Pool, postIds: string[]): Promise<MediaRow[]> {
  const result = await pool.query<MediaRow>(
    `SELECT id, post_id, status, width, height FROM media
      WHERE post_id = ANY($1::uuid[]) AND status = 'approved' ORDER BY post_id, position`,
    [postIds],
  );
  return result.rows;
}

export async function find(db: Pool | PoolClient, id: string): Promise<MediaRow | null> {
  const result = await db.query<MediaRow>("SELECT id, post_id, status, width, height FROM media WHERE id = $1", [id]);
  return result.rows[0] ?? null;
}

export async function setResult(
  client: PoolClient, id: string, status: MediaStatus, size?: { width: number; height: number },
): Promise<void> {
  await client.query("UPDATE media SET status = $2, width = coalesce($3, width), height = coalesce($4, height) WHERE id = $1", [
    id, status, size?.width ?? null, size?.height ?? null,
  ]);
}

export async function statusesFor(client: PoolClient, postId: string): Promise<MediaStatus[]> {
  const result = await client.query<{ status: MediaStatus }>("SELECT status FROM media WHERE post_id = $1", [postId]);
  return result.rows.map((row) => row.status);
}

export async function held(pool: Pool): Promise<MediaRow[]> {
  const result = await pool.query<MediaRow>(
    "SELECT id, post_id, status, width, height FROM media WHERE status = 'held' ORDER BY created_at LIMIT 50",
  );
  return result.rows;
}

/** Removes records of uploads that were never used in a post. */
export async function takeAbandoned(pool: Pool): Promise<string[]> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM media WHERE id IN (
       SELECT id FROM media WHERE post_id IS NULL AND status = 'quarantined' AND created_at < now() - interval '24 hours' LIMIT 20
     ) RETURNING id`,
  );
  return result.rows.map((row) => row.id);
}
