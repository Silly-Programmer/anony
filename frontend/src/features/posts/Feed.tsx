"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, ApiError, cachedGet } from "@/shared/api-client";
import { ErrorState, PostSkeletons } from "@/shared/ui/states";
import { cache } from "./feedCache";
import { PostComposer } from "./PostComposer";
import { PostItem } from "./PostItem";
import type { FeedConfig, Post } from "./types";

interface Page {
  posts: Post[];
  next_cursor: string | null;
}

const filters = {
  All: () => true,
  Yours: (post: Post) => post.mine,
  Liked: (post: Post) => post.liked,
  Replied: (post: Post) => post.reply_count > 0,
};

const POLL_BASE_MS = 15_000;
const POLL_MAX_MS = 180_000;
// How many of the newest on-screen posts to re-check when something disappeared.
const CHECK_LIMIT = 20;

export function Feed({ sort, rating = "general" }: { sort: "latest" | "popular"; rating?: "general" | "nsfw" }) {
  const id = `${rating}:${sort}`;
  const [saved] = useState(() => {
    const found = cache.get(id);
    return found && Date.now() - found.at < 120_000 ? found : null;
  });
  const [posts, setPosts] = useState<Post[]>(saved?.posts ?? []);
  const [next, setNext] = useState<string | null>(saved?.next ?? null);
  const [config, setConfig] = useState<FeedConfig | null>(null);
  const [loading, setLoading] = useState(!saved);
  const [problem, setProblem] = useState<unknown>(null);
  const more = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<keyof typeof filters>("All");
  const [incoming, setIncoming] = useState<Post[]>([]);
  // Ids currently intersecting the viewport, so removed posts are not yanked from under the reader.
  const visible = useRef(new Set<string>());
  // Posts flagged removed while on screen; dropped once they scroll away.
  const stale = useRef(new Set<string>());
  const seenComments = useRef(new Set<string>());

  const load = useCallback(
    async (cursor?: string) => {
      setLoading(true);
      setProblem(null);
      try {
        const page = await apiGet<Page>(`/v1/posts?sort=${sort}&rating=${rating}${cursor ? `&cursor=${cursor}` : ""}`);
        setPosts((old) => (cursor ? [...old, ...page.posts.filter((p) => !old.some((o) => o.id === p.id))] : page.posts));
        setNext(page.next_cursor);
      } catch (error) {
        setProblem(error);
        setIncoming([]);
      }
      setLoading(false);
    },
    [sort, rating],
  );

  // Pull the top of the feed: collect unseen posts, and drop posts that are gone.
  const pollForNewer = useCallback(async () => {
    if (sort !== "latest" || problem !== null) return false;
    try {
      const page = await apiGet<Page>(`/v1/posts?sort=latest&rating=${rating}`);
      const returned = new Set(page.posts.map((p) => p.id));
      const fresh = new Map(page.posts.map((p) => [p.id, p]));
      setPosts((current) => {
        const seen = new Set(current.map((p) => p.id));
        setIncoming((old) => {
          const incomingSeen = new Set(old.map((p) => p.id));
          return [...page.posts.filter((p) => !seen.has(p.id) && !incomingSeen.has(p.id)), ...old];
        });
        // Refresh counters for posts still on the first page, so likes and replies
        // made elsewhere show up without a full reload.
        const withCounts = current.map((p) => {
          const latest = fresh.get(p.id);
          if (!latest) return p;
          if (latest.like_count === p.like_count && latest.reply_count === p.reply_count && latest.liked === p.liked) return p;
          return { ...p, like_count: latest.like_count, reply_count: latest.reply_count, liked: latest.liked };
        });
        // Anything on screen that the server no longer returns at the top may be gone.
        const missing = withCounts
          .slice(0, CHECK_LIMIT)
          .filter((p) => !returned.has(p.id) && p.status === "published" && !stale.current.has(p.id));
        if (missing.length) void reconcile(missing);
        return withCounts;
      });
      return page.posts.some((p) => !posts.some((o) => o.id === p.id));
    } catch {
      // A failed poll is not worth a notice; the next one will try again.
    }
    return false;
  }, [sort, rating, posts]);

  // Ask the server about each missing post. 404 means it is gone.
  const reconcile = useCallback(async (missing: Post[]) => {
    const gone = new Set<string>();
    await Promise.all(
      missing.map(async (post) => {
        try {
          await apiGet<{ post: Post }>(`/v1/posts/${post.id}`);
        } catch (error) {
          if (error instanceof ApiError && error.status === 404) gone.add(post.id);
        }
      }),
    );
    if (!gone.size) return;
    setPosts((current) =>
      current.flatMap((p) => {
        if (!gone.has(p.id)) return [p];
        if (visible.current.has(p.id)) {
          // Keep it on screen with a notice; it will be dropped once scrolled away.
          stale.current.add(p.id);
          return [{ ...p, status: "removed" as const }];
        }
        return [];
      }),
    );
  }, []);

  useEffect(() => {
    if (!saved) {
      void load();
      return;
    }
    // Returning to a cached feed: show it at once, keep the scroll position,
    // and quietly ask the server for the current numbers.
    requestAnimationFrame(() => window.scrollTo(0, saved.y));
    void revalidate();
  }, [load, saved]);
  // Ask the server for the top of the feed and merge the result into what is on
  // screen. No loading state: the existing list stays until values differ.
  const revalidate = useCallback(async () => {
    try {
      const page = await apiGet<Page>("/v1/posts?sort=" + sort + "&rating=" + rating);
      const fresh = new Map(page.posts.map((p) => [p.id, p]));
      setPosts((old) => {
        const merged = old.map((p) => {
          const latest = fresh.get(p.id);
          if (!latest) return p;
          if (latest.like_count === p.like_count && latest.reply_count === p.reply_count && latest.liked === p.liked) return p;
          return { ...p, like_count: latest.like_count, reply_count: latest.reply_count, liked: latest.liked };
        });
        const known = new Set(merged.map((p) => p.id));
        const added = page.posts.filter((p) => !known.has(p.id));
        if (added.length) setIncoming((current) => {
          const have = new Set(current.map((p) => p.id));
          return [...added.filter((p) => !have.has(p.id)), ...current];
        });
        return merged;
      });
    } catch {
      // A failed silent refresh is not worth a notice; the old snapshot stays.
    }
  }, [sort, rating]);

  useEffect(() => {
    if (!loading) cache.set(id, { posts, next, y: cache.get(id)?.y ?? 0, at: Date.now() });
  }, [id, posts, next, loading]);
  useEffect(() => {
    if (!more.current || !next || loading || problem !== null) return;
    const watcher = new IntersectionObserver((seen) => seen[0]?.isIntersecting && void load(next), { rootMargin: "600px" });
    watcher.observe(more.current);
    return () => watcher.disconnect();
  }, [next, loading, problem, load]);
  // Visibility of each post, bubbled up from PostItem.
  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<boolean>;
      const article = custom.target as HTMLElement;
      const postId = article.closest("article")?.dataset.postId;
      if (!postId) return;
      if (custom.detail) visible.current.add(postId);
      else {
        visible.current.delete(postId);
        if (stale.current.has(postId)) {
          stale.current.delete(postId);
          setPosts((current) => current.filter((p) => p.id !== postId));
        }
      }
    };
    window.addEventListener("post-visibility", handler);
    return () => window.removeEventListener("post-visibility", handler);
  }, []);
  useEffect(() => {
    const add = (event: Event) => {
      const post = (event as CustomEvent<Post>).detail;
      if (sort === "latest" && post.nsfw === (rating === "nsfw")) setPosts((old) => [post, ...old.filter((p) => p.id !== post.id)]);
    };
    window.addEventListener("posted", add);
    return () => window.removeEventListener("posted", add);
  }, [sort, rating]);

  // Liking a post (here or on its detail page) keeps the feed's copy and cache fresh.
  useEffect(() => {
    const onLike = (event: Event) => {
      const { target, id: postId, liked, count } = (event as CustomEvent<{
        target: "posts" | "comments"; id: string; liked: boolean; count: number;
      }>).detail;
      if (target !== "posts") return;
      const update = (list: Post[]) =>
        list.map((p) => (p.id === postId ? { ...p, liked, like_count: Math.max(0, count) } : p));
      setPosts(update);
    };
    window.addEventListener("like-changed", onLike);
    return () => window.removeEventListener("like-changed", onLike);
  }, []);

  // A reply posted on the post page bumps the count on the feed item and its cache.
  useEffect(() => {
    const onComment = (event: Event) => {
      const postId = (event as CustomEvent<{ postId: string }>).detail.postId;
      const bump = (list: Post[]) => list.map((p) => (p.id === postId ? { ...p, reply_count: p.reply_count + 1 } : p));
      setPosts(bump);
    };
    window.addEventListener("comment-added", onComment);
    return () => window.removeEventListener("comment-added", onComment);
  }, []);

  // A post deleted or nuked anywhere (or opened as a dead link) is dropped from the live list.
  useEffect(() => {
    const onDeleted = (event: Event) => {
      const postId = (event as CustomEvent<{ postId: string }>).detail.postId;
      if (!postId) return;
      setPosts((old) => old.filter((p) => p.id !== postId));
      setIncoming((old) => old.filter((p) => p.id !== postId));
    };
    window.addEventListener("post-deleted", onDeleted);
    return () => window.removeEventListener("post-deleted", onDeleted);
  }, []);
  useEffect(() => void cachedGet<FeedConfig>("/v1/feeds/config").then(setConfig, () => { }), []);

  const waiting = posts.filter((p) => p.status === "pending").map((p) => p.id).join();
  useEffect(() => {
    if (!waiting) return;
    let tries = 0;
    const timer = setInterval(async () => {
      if (++tries > 30) return clearInterval(timer);
      for (const id of waiting.split(",")) {
        const found = await apiGet<{ post: Post }>(`/v1/posts/${id}`).catch(() => null);
        if (found) setPosts((old) => old.map((p) => (p.id === id ? found.post : p)));
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [waiting]);

  // New posts and removals arrive over the shared SSE stream, so there is no timer.
  // The focus/visibility refresh stays as a safety net after a reconnect.
  useEffect(() => {
    if (sort !== "latest") return;
    const seen = () => {
      if (document.visibilityState === "visible" && navigator.onLine !== false) void pollForNewer();
    };
    const onEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ type: string; id: string; nsfw?: boolean; postId?: string }>).detail;
      if (detail.type === "post-removed") {
        setPosts((old) => old.filter((p) => p.id !== detail.id));
        setIncoming((old) => old.filter((p) => p.id !== detail.id));
      } else if (detail.type === "comment-new") {
        const postId = detail.postId;
        if (postId && !seenComments.current.has(detail.id)) {
          seenComments.current.add(detail.id);
          setPosts((old) => old.map((p) => (p.id === postId ? { ...p, reply_count: p.reply_count + 1 } : p)));
          window.dispatchEvent(new CustomEvent("comment-added", { detail: { postId } }));
        }
      } else if (detail.type === "post-new" || detail.type === "post-changed") {
        seen();
      }
    };
    const stream = new EventSource("/api/v1/reactions/stream");
    stream.onmessage = (message) => {
      let data: { target?: string; type?: string };
      try { data = JSON.parse(message.data); } catch { return; }
      // Like events are handled by LikeButton; feed events come through here.
      if (data.type === "post-new" || data.type === "post-changed" || data.type === "post-removed" || data.type === "comment-new") {
        window.dispatchEvent(new CustomEvent("feed-event", { detail: data }));
      }
    };
    window.addEventListener("feed-event", onEvent);
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("online", seen);
    window.addEventListener("focus", seen);
    return () => {
      window.removeEventListener("feed-event", onEvent);
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("online", seen);
      window.removeEventListener("focus", seen);
      stream.close();
    };
  }, [sort, pollForNewer]);

  const showIncoming = () => {
    setPosts((old) => {
      const seen = new Set(old.map((p) => p.id));
      return [...incoming.filter((p) => !seen.has(p.id)), ...old];
    });
    setIncoming([]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const shown = posts.filter((p) => filters[filter](p) && p.body.toLowerCase().includes(query.toLowerCase()));

  return (
    <>
      <header className="card pb-4">
        <h1 className="mb-3 font-head text-lg font-bold">
          {rating === "nsfw"
            ? "Sensitive"
            : sort === "latest"
              ? "Home"
              : config?.popular_window_hours
                ? `Popular · last ${config.popular_window_hours} h`
                : "Popular"}
        </h1>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search loaded posts" placeholder="Search loaded posts…" className="w-full rounded-full border border-line bg-surface px-4 py-2 text-base sm:text-sm" />
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(filters) as (keyof typeof filters)[]).map((name) => (
            <button key={name} onClick={() => setFilter(name)} aria-pressed={filter === name} className="cursor-pointer rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold aria-pressed:border-text aria-pressed:bg-text aria-pressed:text-bg">{name}</button>
          ))}
        </div>
      </header>
      {incoming.length > 0 && problem === null && (
        <button type="button" onClick={showIncoming} className="button sticky top-2 z-20 mx-auto mb-3 flex w-max items-center gap-2 shadow-lg" aria-live="polite">
          {incoming.length === 1 ? "1 new post" : `${incoming.length} new posts`}
        </button>
      )}
      {sort === "latest" && config && (
        <div className="card py-4">
          <PostComposer config={config} rating={rating} onPosted={(post) => setPosts((old) => [post, ...old])} />
        </div>
      )}
      <div onClickCapture={() => { const entry = cache.get(id); if (entry) entry.y = window.scrollY; }}>
        {shown.map((post, index) => (
          <PostItem key={post.id} moved={rating === "general" && post.nsfw} rank={sort === "popular" ? index + 1 : undefined} post={post} onDeleted={() => setPosts((old) => old.filter((p) => p.id !== post.id))} />
        ))}
      </div>
      {!loading && posts.length > 0 && shown.length === 0 && <p className="py-4 text-muted">No loaded posts match.</p>}
      {loading && <PostSkeletons />}
      {problem !== null && <ErrorState error={problem} onRetry={() => load(posts.length ? (next ?? undefined) : undefined)} />}
      {!loading && problem === null && posts.length === 0 && (
        <p className="py-8 text-center text-muted">{sort === "latest" ? "No posts yet. Write the first one." : "Nothing popular in the last two days."}</p>
      )}
      {!loading && problem === null && next && (
        <button ref={more} className="button-quiet mt-4" onClick={() => load(next)}>Load older posts</button>
      )}
      {!loading && !next && posts.length > 0 && <p className="py-6 text-center text-sm text-muted">You’re all caught up</p>}
    </>
  );
}