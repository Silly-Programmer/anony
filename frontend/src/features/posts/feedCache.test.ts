import assert from "node:assert/strict";
import { test } from "node:test";
import { cache, patchPost } from "./feedCache.ts";
import type { Post } from "./types.ts";

test("a change reaches every saved feed", () => {
  const post = { id: "a", liked: false, like_count: 0 } as Post;
  for (const name of ["general:latest", "general:popular"]) cache.set(name, { posts: [post], next: null, y: 0, at: 0 });
  patchPost("a", () => ({ liked: true, like_count: 1 }));
  for (const entry of cache.values()) assert.deepEqual([entry.posts[0]!.liked, entry.posts[0]!.like_count], [true, 1]);
});
