// Admin "Delete forever": unconditional hard delete. Bypasses preservation holds.
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { transaction } from "../../core/database.ts";
import { idParam, notFound } from "../../core/input.ts";
import type { AdminGuard } from "../admin_auth/index.ts";
import * as comments from "../comments/index.ts";
import * as posts from "../posts/index.ts";
import * as media from "../uploads/index.ts";
import { storedFor } from "../uploads/index.ts";

export function eraseRoutes(
  app: FastifyInstance,
  deps: {
    pool: Pool;
    admin: AdminGuard;
    files?: { removeFiles(ids: string[]): Promise<void> };
    preserveDays: number; // kept for compatibility; unused for hard nuke
  },
): void {
  const { pool, admin, files } = deps;

  const params = z.object({
    type: z.enum(["post", "comment"]),
    id: z.uuid(),
  });

  app.delete("/api/v1/admin/content/:type/:id", async (request, reply) => {
    await admin(request);
    const { type, id } = (() => {
      const parsed = params.safeParse(request.params);
      if (!parsed.success) throw notFound();
      return parsed.data;
    })();

    const result = await transaction(pool, async (client) => {
      // 1. Gather media ids to delete files for.
      const mediaIds: string[] = [];
      let postId: string | null = null;
      let commentIdsToErase: string[] = [];

      if (type === "post") {
        postId = id;
        const rows = await storedFor(pool, id);
        mediaIds.push(...rows.map((r) => r.id));
        // All replies under this post (recursive tree, if the helper exists; else all comments of the post)
        try {
          const all = await client.query<{ id: string }>(
            "SELECT id FROM comments WHERE post_id = $1",
            [id],
          );
          commentIdsToErase = all.rows.map((r) => r.id);
        } catch {
          // Fallback: no comment ids; cascade will handle.
        }
      } else {
        // comment: find its post + subtree
        const row = await client.query<{ post_id: string }>(
          "SELECT post_id FROM comments WHERE id = $1",
          [id],
        );
        postId = row.rows[0]?.post_id ?? null;
        // Subtree via recursive CTE
        try {
          const sub = await client.query<{ id: string }>(
            `WITH RECURSIVE tree AS (
               SELECT id FROM comments WHERE id = $1
               UNION ALL
               SELECT c.id FROM comments c JOIN tree t ON c.parent_id = t.id
             ) SELECT id FROM tree`,
            [id],
          );
          commentIdsToErase = sub.rows.map((r) => r.id);
        } catch {
          commentIdsToErase = [id];
        }
        // Media files for the parent post are NOT removed when deleting a single reply,
        // unless you want nuke to also wipe post media; leaving post media intact for reply-only deletes.
      }

      // 2. Delete storage files first (quarantine/processed/thumbs).
      if (files && mediaIds.length) {
        await files.removeFiles(mediaIds).catch(() => {});
      }

      // 3. Delete DB rows (order matters due to foreign keys).
      // Likes on comments in subtree
      if (commentIdsToErase.length) {
        await client.query("DELETE FROM comment_likes WHERE comment_id = ANY($1::uuid[])", [commentIdsToErase]);
        await client.query("DELETE FROM comments WHERE id = ANY($1::uuid[])", [commentIdsToErase]);
      }

      if (type === "post" && postId) {
        await client.query("DELETE FROM post_likes WHERE post_id = $1", [postId]);
        // Reports targeting this post or any of its comments
        const allTargets = [postId, ...commentIdsToErase];
        await client.query("DELETE FROM reports WHERE target_id = ANY($1::uuid[])", [allTargets]);
        // Violations (strikes) targeting this post or comments
        await client.query("DELETE FROM violations WHERE target_id = ANY($1::uuid[])", [allTargets]);
        // Manual pauses targeting this post/comment
        await client.query("DELETE FROM pauses WHERE target_id = ANY($1::uuid[])", [allTargets]);
        // Media rows + moderation records
        if (mediaIds.length) {
          await client.query("DELETE FROM moderation_results WHERE media_id = ANY($1::uuid[])", [mediaIds]);
          await client.query("DELETE FROM moderation_jobs WHERE media_id = ANY($1::uuid[])", [mediaIds]);
          await client.query("DELETE FROM media WHERE id = ANY($1::uuid[])", [mediaIds]);
        }
        // Finally the post itself (comments should already be gone via subtree query above;
        // if any remain due to an error, cascade on post_id handles them).
        await client.query("DELETE FROM posts WHERE id = $1", [postId]);
      } else if (type === "comment" && commentIdsToErase.length) {
        // For comment-only delete: remove reports/violations/pauses targeting the comment subtree
        await client.query("DELETE FROM reports WHERE target_id = ANY($1::uuid[])", [commentIdsToErase]);
        await client.query("DELETE FROM violations WHERE target_id = ANY($1::uuid[])", [commentIdsToErase]);
        await client.query("DELETE FROM pauses WHERE target_id = ANY($1::uuid[])", [commentIdsToErase]);
      }

      return { type, id, postId, comments: commentIdsToErase.length, media: mediaIds.length };
    });

    return { done: true, ...result };
  });
}
