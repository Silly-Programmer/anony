// Permanently erases deleted or removed posts. Each feature reads and deletes its own rows.
import type { Pool } from "pg";
import { transaction } from "../../core/database.ts";
import * as comments from "../comments/index.ts";
import * as posts from "../posts/index.ts";
import * as reports from "../reports/index.ts";
import * as media from "../uploads/index.ts";

/**
 * A post goes once its preservation period (if any) is over and it was deleted, or removed for a day.
 * It stays while a file still has to be erased, or while an urgent report about it is not dismissed.
 */
export async function erasePosts(pool: Pool): Promise<number> {
  return transaction(pool, async (client) => {
    const candidates = await posts.erasable(client);
    const all = candidates.map((post) => post.id);
    const replies = await comments.under(client, all);
    const flags = await reports.flags(client, [...all, ...replies.map((reply) => reply.id)]);
    const blocked = new Set(await media.postsWithFiles(client, all));
    for (const reply of replies) if (reply.preserved || flags.urgent.has(reply.id)) blocked.add(reply.post_id);
    const ids = candidates
      .filter((post) => !blocked.has(post.id) && !flags.urgent.has(post.id) && (!post.recent || flags.removed.has(post.id)))
      .map((post) => post.id);
    await reports.erase(client, [...ids, ...replies.filter((reply) => ids.includes(reply.post_id)).map((reply) => reply.id)]);
    await media.eraseRows(client, ids);
    await posts.erase(client, ids);
    return ids.length;
  });
}
