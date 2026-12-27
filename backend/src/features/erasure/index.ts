// Permanently erases the rows of deleted or removed posts. It spans several features' tables on purpose,
// so that "delete everything about a post" lives in one place.
import type { Pool } from "pg";
import { transaction } from "../../core/database.ts";

/**
 * A post goes once its author deleted it, an admin removed it, or it has been "removed" for a day
 * (so the author can see that an image was rejected). It stays while a file still has to be erased,
 * or while an urgent report about it or its comments has not been dismissed.
 */
export async function erasePosts(pool: Pool): Promise<number> {
  return transaction(pool, async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `SELECT p.id FROM posts p
        WHERE (p.deleted_at IS NOT NULL
               OR (p.status = 'removed' AND (p.created_at < now() - interval '1 day'
                   OR EXISTS (SELECT 1 FROM reports r
                               WHERE r.target_type = 'post' AND r.target_id = p.id AND r.state = 'removed'))))
          AND NOT EXISTS (SELECT 1 FROM media m WHERE m.post_id = p.id AND m.files_deleted_at IS NULL)
          AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.urgent AND r.state <> 'dismissed'
                            AND (r.target_id = p.id OR r.target_id IN (SELECT id FROM comments c WHERE c.post_id = p.id)))
        LIMIT 100 FOR UPDATE OF p SKIP LOCKED`,
    );
    const ids = rows.map((row) => row.id);
    if (ids.length) {
      // Reports have no foreign key. Jobs and scores go with media; comments and likes go with posts.
      await client.query(
        `DELETE FROM reports WHERE target_id = ANY($1::uuid[])
            OR target_id IN (SELECT id FROM comments WHERE post_id = ANY($1::uuid[]))`,
        [ids],
      );
      await client.query("DELETE FROM media WHERE post_id = ANY($1::uuid[])", [ids]);
      await client.query("DELETE FROM posts WHERE id = ANY($1::uuid[])", [ids]);
    }
    // Images whose post was deleted by hand, once their files are gone.
    await client.query("DELETE FROM media WHERE post_id IS NULL AND files_deleted_at IS NOT NULL");
    return ids.length;
  });
}
