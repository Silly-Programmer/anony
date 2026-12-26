import type { Visitor } from "../anonymous_identity/index.ts";
import type { CommentRow } from "./repository.ts";

/** Deleted and removed comments keep their place in the thread, without their text. */
export const commentView = (row: CommentRow, visitor: Visitor | null, liked: Set<string>, postAuthor: string | null) => ({
  id: row.id,
  parent_id: row.parent_id,
  depth: row.depth,
  name: row.visible ? row.author_name : null,
  /** Written by the person who made the post. */
  op: row.visible && postAuthor !== null && row.author_id === postAuthor,
  body: row.visible ? row.body : null,
  like_count: row.visible ? row.like_count : 0,
  created_at: row.created_at.toISOString(),
  mine: row.visible && visitor !== null && row.author_id === visitor.id,
  liked: liked.has(row.id),
});
