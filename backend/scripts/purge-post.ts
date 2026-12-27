// Permanently erases one post: its image files and every database row about it.
// Usage (from backend/):  node --env-file=../.env scripts/purge-post.ts            lists recent posts
//                         node --env-file=../.env scripts/purge-post.ts <post-id>  erases one
import pg from "pg";
import { createS3Storage } from "../src/core/storage.ts";
import { keys } from "../src/features/uploads/keys.ts";

const need = (name: string) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is missing from .env`);
  return value;
};
const id = process.argv[2];
const db = new pg.Client({ connectionString: need("DATABASE_URL") });
await db.connect();

try {
  if (!id) {
    const { rows } = await db.query("SELECT id, status, rating, left(body, 40) AS body, created_at FROM posts ORDER BY created_at DESC LIMIT 10");
    console.table(rows);
  } else {
    const storage = createS3Storage({
      bucketUrl: need("S3_BUCKET_URL"), region: process.env.S3_REGION?.trim() || "auto",
      accessKeyId: need("S3_ACCESS_KEY_ID"), secretAccessKey: need("S3_SECRET_ACCESS_KEY"),
    });
    await db.query("BEGIN");
    const post = await db.query("SELECT 1 FROM posts WHERE id = $1 FOR UPDATE", [id]);
    if (!post.rowCount) throw new Error("no post has that id");

    const images = (await db.query("SELECT id FROM media WHERE post_id = $1", [id])).rows;
    // Files first: if storage fails, the rows stay and you can run this again.
    for (const image of images) {
      for (const key of [keys.quarantine(image.id), keys.clean(image.id), keys.thumbnail(image.id)]) await storage.delete(key);
    }
    // Reports have no foreign key, so they are removed by hand.
    await db.query(
      `DELETE FROM reports WHERE (target_type = 'post' AND target_id = $1)
          OR (target_type = 'comment' AND target_id IN (SELECT id FROM comments WHERE post_id = $1))`,
      [id],
    );
    await db.query("DELETE FROM media WHERE post_id = $1", [id]); // also removes its jobs and scores
    await db.query("DELETE FROM posts WHERE id = $1", [id]); // also removes comments and likes
    await db.query("COMMIT");
    console.log(`erased post ${id} and ${images.length} image(s)`);
  }
} finally {
  // Closing without a commit rolls everything back.
  await db.end();
}
