// What an admin's decision does to posts and comments.
import type { Pool, PoolClient } from "pg";
import { transaction } from "../../core/database.ts";
import * as commentStore from "../comments/index.ts";
import { postStatusFor } from "../moderation/index.ts";
import * as postStore from "../posts/index.ts";
import * as media from "../uploads/index.ts";
import type { Enforcement } from "./index.ts";

/** Puts removed content back after a successful appeal. */
export async function restoreContent(client: PoolClient, type: "post" | "comment", id: string): Promise<void> {
  if (type === "post") {
    const status = postStatusFor(await media.statusesFor(client, id));
    // A post with a refused image stays removed, and keeps its preservation date.
    if (status === "removed") return;
    await postStore.restore(client, id);
    return postStore.setStatus(client, id, status);
  }
  const postId = await commentStore.restore(client, id);
  if (postId) await postStore.adjustReplies(client, postId, 1);
}

/** An admin refused an image: remove the post, and strike its author if asked to. */
export const rejectImagePost = (pool: Pool, enforcement: Enforcement, preserveDays: number) =>
  (postId: string, strike: boolean) =>
    transaction(pool, async (client) => {
      const post = await postStore.forModeration(client, postId);
      await postStore.remove(client, postId, preserveDays);
      if (strike && post?.author_id) {
        await enforcement.strike(client, {
          visitorId: post.author_id, type: "post", targetId: postId, reason: "An image that is not allowed", restorable: false,
        });
      }
    });
