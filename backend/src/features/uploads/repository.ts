// The only code that touches the media table.
import type { Pool, PoolClient } from "pg";

export type MediaStatus = "quarantined" | "approved" | "held" | "rejected";

export interface MediaRow {
  id: string;
  post_id: string | null;
  status: MediaStatus;
  width: number | null;
  height: number | null;
  spoiler: boolean;
}

export async function insert(pool: Pool, id: string, ownerId: string, key: string, mime: string, size: number): Promise<void> {
  await pool.query("INSERT INTO media (id, owner_id, object_key, mime_type, byte_size) VALUES ($1, $2, $3, $4, $5)", [
    id, ownerId, key, mime, size,
  ]);
}

/** Links the owner's unused uploads to a post, in the order given. Returns how many matched. */
export async function attach(client: PoolClient, ids: string[], ownerId: string, postId: string, spoilers: string[]): Promise<number> {
  const result = await client.query(
    `UPDATE media SET post_id = $3, position = array_position($1::uuid[], id), spoiler = id = ANY($4::uuid[])
      WHERE id = ANY($1::uuid[]) AND owner_id = $2 AND post_id IS NULL AND status = 'quarantined'`,
    [ids, ownerId, postId, spoilers],
  );
  return result.rowCount ?? 0;
}

export async function approvedFor(pool: Pool, postIds: string[]): Promise<MediaRow[]> {
  const result = await pool.query<MediaRow>(
    `SELECT id, post_id, status, width, height, spoiler FROM media
      WHERE post_id = ANY($1::uuid[]) AND status = 'approved' ORDER BY post_id, position`,
    [postIds],
  );
  return result.rows;
}

export async function find(db: Pool | PoolClient, id: string): Promise<MediaRow | null> {
  const result = await db.query<MediaRow>("SELECT id, post_id, status, width, height, spoiler FROM media WHERE id = $1", [id]);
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
    "SELECT id, post_id, status, width, height, spoiler FROM media WHERE status = 'held' AND files_deleted_at IS NULL ORDER BY created_at LIMIT 50",
  );
  return result.rows;
}

/**
 * Images whose files are no longer needed. Reads posts, reports and moderation_jobs, but changes none.
 * Kept: anything escalated, anything under an open report (evidence), and images still being checked.
 */
export async function removable(pool: Pool, limit: number): Promise<string[]> {
  const result = await pool.query<{ id: string }>(
    `SELECT m.id FROM media m LEFT JOIN posts p ON p.id = m.post_id
      WHERE m.files_deleted_at IS NULL AND m.status <> 'escalated'
        AND (m.status = 'rejected' OR p.deleted_at IS NOT NULL OR p.status = 'removed'
             OR (m.post_id IS NULL AND m.created_at < now() - interval '24 hours'))
        AND (p.preserve_until IS NULL OR p.preserve_until < now())
        AND NOT EXISTS (SELECT 1 FROM moderation_jobs j WHERE j.media_id = m.id AND j.finished_at IS NULL)
        AND NOT EXISTS (SELECT 1 FROM reports r
                         WHERE r.state = 'open'
                           AND (r.target_id = m.post_id OR r.target_id IN (SELECT id FROM comments c WHERE c.post_id = m.post_id)))
      ORDER BY m.created_at LIMIT $1`,
    [limit],
  );
  return result.rows.map((row) => row.id);
}

export async function markFilesDeleted(pool: Pool, id: string): Promise<void> {
  await pool.query("UPDATE media SET files_deleted_at = now() WHERE id = $1", [id]);
}

/** Posts whose image files are not erased yet. */
export async function postsWithFiles(client: PoolClient, postIds: string[]): Promise<string[]> {
  const result = await client.query("SELECT DISTINCT post_id FROM media WHERE post_id = ANY($1::uuid[]) AND files_deleted_at IS NULL", [postIds]);
  return result.rows.map((row) => row.post_id);
}

/** Rows only: the files must already be gone. Also clears rows whose post was deleted by hand. */
export async function eraseRows(client: PoolClient, postIds: string[]): Promise<void> {
  await client.query("DELETE FROM media WHERE post_id = ANY($1::uuid[]) OR (post_id IS NULL AND files_deleted_at IS NOT NULL)", [postIds]);
}

export async function heldCount(pool: Pool): Promise<number> {
  return (await pool.query("SELECT count(*)::int AS n FROM media WHERE status = 'held' AND files_deleted_at IS NULL")).rows[0].n;
}

/** Every stored image of a post, whatever its status. For admins. */
export async function storedFor(pool: Pool, postId: string): Promise<MediaRow[]> {
  return (await pool.query<MediaRow>("SELECT * FROM media WHERE post_id = $1 AND files_deleted_at IS NULL ORDER BY created_at, id", [postId])).rows;
}

export async function allFor(db: Pool | PoolClient, postId: string): Promise<Array<{ id: string; status: string }>> {
  return (await db.query("SELECT id, status FROM media WHERE post_id = $1", [postId])).rows;
}
