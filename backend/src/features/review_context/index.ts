// What an admin needs to judge a post or reply: its text, state and surroundings.
import type { Pool } from "pg";
import * as comments from "../comments/index.ts";
import * as posts from "../posts/index.ts";
import { storedFor } from "../uploads/index.ts";

export async function describe(pool: Pool, type: "post" | "comment", id: string) {
  if (type === "post") {
    const post = await posts.forModeration(pool, id);
    if (!post) return null;
    return {
      type, id, post_id: id, body: post.body, status: post.status, deleted: post.deleted_at !== null,
      created_at: post.created_at, post_body: null, parent_body: null,
      public: post.status === "published" && !post.deleted_at,
      images: (await storedFor(pool, id)).length,
    };
  }
  const reply = await comments.forModeration(pool, id);
  if (!reply) return null;
  const post = await posts.forModeration(pool, reply.post_id);
  const parent = reply.parent_id ? await comments.forModeration(pool, reply.parent_id) : null;
  return {
    type, id, post_id: reply.post_id, body: reply.body, status: reply.status, deleted: reply.deleted_at !== null,
    created_at: reply.created_at, post_body: post?.body ?? null, parent_body: parent?.body ?? null,
    public: post?.status === "published" && !post.deleted_at && reply.status === "published" && !reply.deleted_at,
    // A reply has no images of its own; these are on the post it belongs to.
    images: (await storedFor(pool, reply.post_id)).length,
  };
}
