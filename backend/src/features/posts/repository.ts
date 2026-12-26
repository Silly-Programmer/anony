// The only code that touches the posts table. Every public read demands a rating.
import type { Pool, PoolClient } from "pg";

export type Rating = "general" | "nsfw";

export interface PostRow {
  id: string;
  author_id: string | null;
  body: string;
  like_count: number;
  reply_count: number;
  created_at: Date;
}

export interface Cursor {
  created_at: Date;
  id: string;
}

const COLUMNS = "id, author_id, body, like_count, reply_count, created_at";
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

export async function find(db: Pool | PoolClient, rating: Rating, id: string): Promise<PostRow | null> {
  const result = await db.query<PostRow>(`SELECT ${COLUMNS} FROM posts WHERE ${VISIBLE} AND id = $2`, [rating, id]);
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

export async function insert(pool: Pool, authorId: string, body: string): Promise<PostRow> {
  const result = await pool.query<PostRow>(`INSERT INTO posts (author_id, body) VALUES ($1, $2) RETURNING ${COLUMNS}`, [authorId, body]);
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
  rating: Rating,
  id: string,
  column: "like_count" | "reply_count",
  by: number,
): Promise<boolean> {
  const result = await client.query(
    `UPDATE posts SET ${column} = greatest(${column} + $3, 0) WHERE ${VISIBLE} AND id = $2`,
    [rating, id, by],
  );
  return result.rowCount === 1;
}

export async function forModeration(pool: Pool, id: string): Promise<{ body: string; status: string } | null> {
  const result = await pool.query("SELECT body, status FROM posts WHERE id = $1", [id]);
  return result.rows[0] ?? null;
}

/** Keeps the row, so there is something to review or preserve. */
export async function remove(client: PoolClient, id: string): Promise<void> {
  await client.query("UPDATE posts SET status = 'removed' WHERE id = $1", [id]);
}
