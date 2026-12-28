// The only code that touches the comments table.
import type { Pool, PoolClient } from "pg";

export interface CommentRow {
  id: string;
  post_id: string;
  parent_id: string | null;
  depth: number;
  author_id: string | null;
  author_name: string;
  body: string;
  like_count: number;
  created_at: Date;
  visible: boolean;
}

const VISIBLE = "status = 'published' AND deleted_at IS NULL";
const COLUMNS = `id, post_id, parent_id, depth, author_id, author_name, body, like_count, created_at, (${VISIBLE}) AS visible`;

export async function thread(pool: Pool, postId: string): Promise<CommentRow[]> {
  const result = await pool.query<CommentRow>(`SELECT ${COLUMNS} FROM comments WHERE post_id = $1 ORDER BY created_at, id`, [postId]);
  return result.rows;
}

export async function depthOf(client: PoolClient, postId: string, id: string): Promise<number | null> {
  const result = await client.query(`SELECT depth FROM comments WHERE id = $1 AND post_id = $2 AND ${VISIBLE}`, [id, postId]);
  return result.rows[0]?.depth ?? null;
}

export async function total(client: PoolClient, postId: string): Promise<number> {
  const result = await client.query("SELECT count(*)::int AS n FROM comments WHERE post_id = $1", [postId]);
  return result.rows[0].n;
}

export async function insert(
  client: PoolClient,
  values: { postId: string; parentId: string | null; depth: number; authorId: string; name: string; body: string },
): Promise<CommentRow> {
  const result = await client.query<CommentRow>(
    `INSERT INTO comments (post_id, parent_id, depth, author_id, author_name, body) VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${COLUMNS}`,
    [values.postId, values.parentId, values.depth, values.authorId, values.name, values.body],
  );
  return result.rows[0]!;
}

/** Returns the post id, or null if nothing was deleted. */
export async function softDelete(client: PoolClient, id: string, authorId: string): Promise<string | null> {
  const result = await client.query(
    `UPDATE comments SET deleted_at = now() WHERE id = $1 AND author_id = $2 AND ${VISIBLE} RETURNING post_id`,
    [id, authorId],
  );
  return result.rows[0]?.post_id ?? null;
}


export async function countLikes(client: PoolClient, id: string, by: number): Promise<string | null> {
  const result = await client.query(
    `UPDATE comments SET like_count = greatest(like_count + $2, 0) WHERE id = $1 AND ${VISIBLE} RETURNING post_id`,
    [id, by],
  );
  return result.rows[0]?.post_id ?? null;
}


/** Who is called what in one thread, so a person keeps one name there. */
export async function names(client: PoolClient, postId: string): Promise<Array<{ author_id: string | null; author_name: string }>> {
  const result = await client.query("SELECT DISTINCT author_id, author_name FROM comments WHERE post_id = $1", [postId]);
  return result.rows;
}

export async function forModeration(
  db: Pool | PoolClient,
  id: string,
): Promise<{ body: string; status: string; post_id: string; parent_id: string | null; author_id: string | null; deleted_at: Date | null; created_at: Date } | null> {
  const result = await db.query("SELECT body, status, post_id, parent_id, author_id, deleted_at, created_at FROM comments WHERE id = $1", [id]);
  return result.rows[0] ?? null;
}

/** Also removes a hidden reply. `counted` says whether it was still in the post's reply count. */
export async function remove(client: PoolClient, id: string, preserveDays: number): Promise<{ post_id: string; counted: boolean } | null> {
  const result = await client.query(
    `WITH old AS (SELECT id, status FROM comments WHERE id = $1 AND status IN ('published', 'held') AND deleted_at IS NULL FOR UPDATE)
     UPDATE comments c SET status = 'removed', preserve_until = now() + make_interval(days => $2)
       FROM old WHERE c.id = old.id RETURNING c.post_id, old.status = 'published' AS counted`,
    [id, preserveDays],
  );
  return result.rows[0] ?? null;
}

/** Returns the post id if a published reply was hidden. */
export async function hide(client: PoolClient, id: string): Promise<string | null> {
  const result = await client.query(`UPDATE comments SET status = 'held' WHERE id = $1 AND ${VISIBLE} RETURNING post_id`, [id]);
  return result.rows[0]?.post_id ?? null;
}

export async function unhide(client: PoolClient, id: string): Promise<string | null> {
  const result = await client.query(
    "UPDATE comments SET status = 'published' WHERE id = $1 AND status = 'held' AND deleted_at IS NULL RETURNING post_id",
    [id],
  );
  return result.rows[0]?.post_id ?? null;
}

export async function restore(client: PoolClient, id: string): Promise<string | null> {
  const result = await client.query(
    "UPDATE comments SET status = 'published', preserve_until = NULL WHERE id = $1 AND status = 'removed' AND deleted_at IS NULL RETURNING post_id",
    [id],
  );
  return result.rows[0]?.post_id ?? null;
}

/** Comment ids under each post, and whether any of them is still being preserved. */
export async function under(client: PoolClient, postIds: string[]): Promise<Array<{ id: string; post_id: string; preserved: boolean }>> {
  const result = await client.query(
    "SELECT id, post_id, coalesce(preserve_until > now(), false) AS preserved FROM comments WHERE post_id = ANY($1::uuid[])",
    [postIds],
  );
  return result.rows;
}

export async function likeCount(client: PoolClient, id: string): Promise<number> {
  const result = await client.query("SELECT like_count FROM comments WHERE id = $1", [id]);
  return result.rows[0]?.like_count ?? 0;
}

export async function keep(client: PoolClient, id: string, days: number): Promise<void> {
  await client.query("UPDATE comments SET preserve_until = now() + make_interval(days => $2) WHERE id = $1", [id, days]);
}

export async function recentIds(pool: Pool, limit: number): Promise<string[]> {
  return (await pool.query("SELECT id FROM comments ORDER BY created_at DESC LIMIT $1", [limit])).rows.map((row) => row.id);
}

/** Content being held for legal reasons, newest decision first. */
export async function preserved(pool: Pool, limit: number): Promise<Array<{ id: string; keep_until: Date }>> {
  const result = await pool.query(
    "SELECT id, preserve_until AS keep_until FROM comments WHERE preserve_until > now() ORDER BY preserve_until DESC LIMIT $1",
    [limit],
  );
  return result.rows;
}

/** A reply and everything under it. */
export async function subtree(client: PoolClient, id: string): Promise<Array<{ id: string; post_id: string; visible: boolean }>> {
  const result = await client.query(
    `WITH RECURSIVE tree AS (
       SELECT * FROM comments WHERE id = $1
       UNION ALL SELECT c.* FROM comments c JOIN tree t ON c.parent_id = t.id)
     SELECT id, post_id, status = 'published' AND deleted_at IS NULL AS visible FROM tree`,
    [id],
  );
  return result.rows;
}

export async function erase(client: PoolClient, id: string): Promise<void> {
  await client.query("DELETE FROM comments WHERE id = $1", [id]);
}
