// The only code that touches the posts table. Every public read demands a rating.
import type { Pool, PoolClient } from "pg";

export type Rating = "general" | "nsfw";

export type Status = "pending" | "published" | "held" | "removed";

export interface PostRow {
  id: string;
  author_id: string | null;
  author_name: string;
  rating: Rating;
  status: Status;
  body: string;
  like_count: number;
  reply_count: number;
  created_at: Date;
}

export interface Cursor {
  created_at: Date;
  id: string;
}

const COLUMNS = "id, author_id, author_name, rating, status, body, like_count, reply_count, created_at";
const VISIBLE = "rating = $1 AND status = 'published' AND deleted_at IS NULL";

export async function latest(pool: Pool, rating: Rating, limit: number, after?: Cursor): Promise<PostRow[]> {
  const where = after ? "AND (created_at, id) < ($3, $4)" : "";
  const result = await pool.query<PostRow>(
    `SELECT ${COLUMNS} FROM posts WHERE ${VISIBLE} ${where} ORDER BY created_at DESC, id DESC LIMIT $2`,
    after ? [rating, limit, after.created_at, after.id] : [rating, limit],
  );
  return result.rows;
}

export async function popular(pool: Pool, rating: Rating, limit: number, hours: number): Promise<PostRow[]> {
  const result = await pool.query<PostRow>(
    `SELECT ${COLUMNS} FROM posts WHERE ${VISIBLE} AND created_at > now() - make_interval(hours => $3)
      ORDER BY like_count DESC, reply_count DESC, created_at DESC LIMIT $2`,
    [rating, limit, hours],
  );
  return result.rows;
}

/** For reading one post. Callers pass every rating the visitor may see. */
export async function find(db: Pool | PoolClient, ratings: Rating[], id: string): Promise<PostRow | null> {
  const result = await db.query<PostRow>(
    `SELECT ${COLUMNS} FROM posts WHERE rating = ANY($1::content_rating[]) AND status = 'published' AND deleted_at IS NULL AND id = $2`,
    [ratings, id],
  );
  return result.rows[0] ?? null;
}

/** An author may see their own post while its images are being checked, or just after removal. */
const WAITING = `author_id = $2 AND deleted_at IS NULL
  AND (status IN ('pending', 'held') OR (status = 'removed' AND created_at > now() - interval '1 day'))`;

export async function waiting(pool: Pool, rating: Rating, authorId: string): Promise<PostRow[]> {
  const result = await pool.query<PostRow>(
    `SELECT ${COLUMNS} FROM posts WHERE rating = $1 AND ${WAITING} ORDER BY created_at DESC LIMIT 10`,
    [rating, authorId],
  );
  return result.rows;
}

export async function findWaiting(pool: Pool, ratings: Rating[], authorId: string, id: string): Promise<PostRow | null> {
  const result = await pool.query<PostRow>(
    `SELECT ${COLUMNS} FROM posts WHERE rating = ANY($1::content_rating[]) AND ${WAITING} AND id = $3`,
    [ratings, authorId, id],
  );
  return result.rows[0] ?? null;
}

export async function isRepeat(pool: Pool, authorId: string, body: string): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1 FROM posts WHERE author_id = $1 AND body = $2 AND deleted_at IS NULL
        AND created_at > now() - interval '10 minutes' LIMIT 1`,
    [authorId, body],
  );
  return result.rows.length > 0;
}

export async function insert(
  client: PoolClient,
  values: { authorId: string; name: string; body: string; rating: Rating; status: Status },
): Promise<PostRow> {
  const result = await client.query<PostRow>(
    `INSERT INTO posts (author_id, author_name, body, rating, status) VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUMNS}`,
    [values.authorId, values.name, values.body, values.rating, values.status],
  );
  return result.rows[0]!;
}

export async function softDelete(pool: Pool, id: string, authorId: string): Promise<boolean> {
  const result = await pool.query(
    "UPDATE posts SET deleted_at = now() WHERE id = $1 AND author_id = $2 AND deleted_at IS NULL",
    [id, authorId],
  );
  return result.rowCount === 1;
}

/** Changes a counter on a visible post and locks the row. False if the post is not visible. */
export async function count(
  client: PoolClient,
  ratings: Rating[],
  id: string,
  column: "like_count" | "reply_count",
  by: number,
): Promise<boolean> {
  const result = await client.query(
    `UPDATE posts SET ${column} = greatest(${column} + $3, 0) WHERE rating = ANY($1::content_rating[]) AND status = 'published' AND deleted_at IS NULL AND id = $2`,
    [ratings, id, by],
  );
  return result.rowCount === 1;
}

export async function forModeration(
  db: Pool | PoolClient,
  id: string,
): Promise<{ body: string; status: Status; rating: Rating; author_id: string | null; deleted_at: Date | null; created_at: Date } | null> {
  const result = await db.query("SELECT body, status, rating, author_id, deleted_at, created_at FROM posts WHERE id = $1", [id]);
  return result.rows[0] ?? null;
}


/** The result of an image check. Never revives a post that was already removed. */
export async function setStatus(client: PoolClient, id: string, status: Status): Promise<void> {
  await client.query("UPDATE posts SET status = $2 WHERE id = $1 AND status <> 'removed'", [id, status]);
}

/** Locks the post, so two image results for it are applied one after the other. */
export async function lock(client: PoolClient, id: string): Promise<void> {
  await client.query("SELECT 1 FROM posts WHERE id = $1 FOR UPDATE", [id]);
}

export async function moveToSensitive(client: PoolClient, id: string): Promise<void> {
  await client.query("UPDATE posts SET rating = 'nsfw' WHERE id = $1", [id]);
}

/** Hides the post and keeps it, restricted, for the given number of days. */
export async function remove(client: PoolClient, id: string, preserveDays: number): Promise<void> {
  await client.query("UPDATE posts SET status = 'removed', preserve_until = now() + make_interval(days => $2) WHERE id = $1", [id, preserveDays]);
}

export async function restore(client: PoolClient, id: string): Promise<void> {
  await client.query("UPDATE posts SET status = 'published', preserve_until = NULL WHERE id = $1 AND status = 'removed'", [id]);
}

/** Deleted or removed posts whose preservation period is over. `recent` = removed less than a day ago. */
export async function erasable(client: PoolClient): Promise<Array<{ id: string; recent: boolean }>> {
  const result = await client.query(
    `SELECT id, (deleted_at IS NULL AND created_at > now() - interval '1 day') AS recent FROM posts
      WHERE (deleted_at IS NOT NULL OR status = 'removed') AND (preserve_until IS NULL OR preserve_until < now())
      ORDER BY created_at LIMIT 5000 FOR UPDATE SKIP LOCKED`,
  );
  return result.rows;
}

export async function erase(client: PoolClient, ids: string[]): Promise<void> {
  await client.query("DELETE FROM posts WHERE id = ANY($1::uuid[])", [ids]);
}

/** For replies going away or coming back, which must be counted even while the post itself is hidden. */
export async function adjustReplies(client: PoolClient, id: string, by: number): Promise<void> {
  await client.query("UPDATE posts SET reply_count = greatest(reply_count + $2, 0) WHERE id = $1", [id, by]);
}

/** Hides a published post until an admin decides. */
export async function hide(client: PoolClient, id: string): Promise<void> {
  await client.query("UPDATE posts SET status = 'held' WHERE id = $1 AND status = 'published'", [id]);
}

export async function unhide(client: PoolClient, id: string, status: Status): Promise<void> {
  await client.query("UPDATE posts SET status = $2 WHERE id = $1 AND status = 'held'", [id, status]);
}

export async function likeCount(client: PoolClient, id: string): Promise<number> {
  const result = await client.query("SELECT like_count FROM posts WHERE id = $1", [id]);
  return result.rows[0]?.like_count ?? 0;
}

/** Keeps a post its author deleted, restricted, because someone reported it. */
export async function keep(client: PoolClient, id: string, days: number): Promise<void> {
  await client.query("UPDATE posts SET preserve_until = now() + make_interval(days => $2) WHERE id = $1", [id, days]);
}

export async function countRecent(pool: Pool): Promise<number> {
  return (await pool.query("SELECT count(*)::int AS n FROM posts WHERE created_at > now() - interval '24 hours'")).rows[0].n;
}

export async function recentIds(pool: Pool, limit: number): Promise<string[]> {
  return (await pool.query("SELECT id FROM posts ORDER BY created_at DESC LIMIT $1", [limit])).rows.map((row) => row.id);
}

/** Content being held for legal reasons, newest decision first. */
export async function preserved(pool: Pool, limit: number): Promise<Array<{ id: string; keep_until: Date }>> {
  const result = await pool.query(
    "SELECT id, preserve_until AS keep_until FROM posts WHERE preserve_until > now() ORDER BY preserve_until DESC LIMIT $1",
    [limit],
  );
  return result.rows;
}
