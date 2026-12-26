import type { Visitor } from "../anonymous_identity/index.ts";
import type { ImageView } from "../uploads/index.ts";
import type { PostRow } from "./repository.ts";

/** What a browser may see. The author id never leaves the server. */
export const postView = (row: PostRow, visitor: Visitor | null, liked: Set<string>, images = new Map<string, ImageView[]>()) => ({
  id: row.id,
  name: row.author_name,
  body: row.body,
  nsfw: row.rating === "nsfw",
  status: row.status,
  images: images.get(row.id) ?? [],
  like_count: row.like_count,
  reply_count: row.reply_count,
  created_at: row.created_at.toISOString(),
  mine: visitor !== null && row.author_id === visitor.id,
  liked: liked.has(row.id),
});
