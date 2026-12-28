// What each feed showed last, so coming back keeps your place. A change made anywhere
// (another feed, or the post page) must reach every saved copy, not only the one on screen.
import type { Post } from "./types";

export const cache = new Map<string, { posts: Post[]; next: string | null; y: number; at: number }>();

// Comment ids already counted per post, so the same comment-new is not applied twice.
const seenComments = new Map<string, Set<string>>();

export function updateCached(change: (posts: Post[]) => Post[]): void {
  for (const entry of cache.values()) entry.posts = change(entry.posts);
}

export const patchPost = (id: string, patch: (post: Post) => Partial<Post>) =>
  updateCached((posts) => posts.map((post) => (post.id === id ? { ...post, ...patch(post) } : post)));

// Listens once for the whole site, so it works while no feed is mounted.
if (typeof window !== "undefined") {
  const on = <T>(name: string, handle: (detail: T) => void) =>
    window.addEventListener(name, (event) => handle((event as CustomEvent<T>).detail));

  on<{ target: string; id: string; liked: boolean; count: number }>("like-changed", (like) => {
    if (like.target === "posts") patchPost(like.id, () => ({ liked: like.liked, like_count: like.count }));
  });
  on<{ postId: string }>("comment-added", ({ postId }) => patchPost(postId, (p) => ({ reply_count: p.reply_count + 1 })));
  on<{ postId: string }>("comment-removed", ({ postId }) =>
    patchPost(postId, (p) => ({ reply_count: Math.max(0, p.reply_count - 1) })),
  );
  // The shared SSE stream dispatches this for every new reply, on every page,
  // so the cached snapshot stays right even while a different page is open.
  on<{ id: string; postId?: string }>("comment-new", ({ id, postId }) => {
    if (!postId) return;
    const seen = seenComments.get(postId) ?? new Set<string>();
    if (seen.has(id)) return;
    seen.add(id);
    seenComments.set(postId, seen);
    patchPost(postId, (p) => ({ reply_count: p.reply_count + 1 }));
  });
  on<{ postId: string }>("post-deleted", ({ postId }) => updateCached((posts) => posts.filter((p) => p.id !== postId)));
}
