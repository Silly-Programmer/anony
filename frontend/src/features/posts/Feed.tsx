"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet } from "@/shared/api-client";
import { ErrorState, PostSkeletons } from "@/shared/ui/states";
import { PostComposer } from "./PostComposer";
import { PostItem } from "./PostItem";
import type { FeedConfig, Post } from "./types";

interface Page {
  posts: Post[];
  next_cursor: string | null;
}

// Search and filters work on the posts already loaded.
const filters = {
  All: () => true,
  Yours: (post: Post) => post.mine,
  Liked: (post: Post) => post.liked,
  Replied: (post: Post) => post.reply_count > 0,
};

// What each feed showed last, so coming back from a post keeps your place.
const cache = new Map<string, { posts: Post[]; next: string | null; y: number; at: number }>();

export function Feed({ sort, write, rating = "general" }: { sort: "latest" | "popular"; write?: boolean; rating?: "general" | "nsfw" }) {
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
      }
      setLoading(false);
    },
    [sort, rating],
  );

  useEffect(() => {
    if (!saved) void load();
    else requestAnimationFrame(() => window.scrollTo(0, saved.y));
  }, [load, saved]);
  useEffect(() => {
    if (!loading) cache.set(id, { posts, next, y: cache.get(id)?.y ?? 0, at: Date.now() });
  }, [id, posts, next, loading]);
  // Older posts load as the button comes near; it stays for keyboards and old browsers.
  useEffect(() => {
    if (!more.current || !next || loading || problem !== null) return;
    const watcher = new IntersectionObserver((seen) => seen[0]?.isIntersecting && void load(next), { rootMargin: "600px" });
    watcher.observe(more.current);
    return () => watcher.disconnect();
  }, [next, loading, problem, load]);
  // Posts written in the pop-up composer.
  useEffect(() => {
    const add = (event: Event) => {
      const post = (event as CustomEvent<Post>).detail;
      if (sort === "latest" && post.nsfw === (rating === "nsfw")) setPosts((old) => [post, ...old.filter((p) => p.id !== post.id)]);
    };
    window.addEventListener("posted", add);
    return () => window.removeEventListener("posted", add);
  }, [sort, rating]);
  useEffect(() => void apiGet<FeedConfig>("/v1/feeds/config").then(setConfig, () => {}), []);

  // While your own images are being checked, ask again for those posts only.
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

  const shown = posts.filter((p) => filters[filter](p) && p.body.toLowerCase().includes(query.toLowerCase()));

  return (
    <>
      <header className="card pb-4">
        <h1 className="mb-3 font-head text-lg font-bold">{rating === "nsfw" ? "Sensitive" : sort === "latest" ? "Home" : "Popular"}</h1>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search loaded posts" placeholder="Search loaded posts…" className="w-full rounded-full border border-line bg-surface px-4 py-2 text-base sm:text-sm" />
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(filters) as (keyof typeof filters)[]).map((name) => (
            <button key={name} onClick={() => setFilter(name)} aria-pressed={filter === name} className="cursor-pointer rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold aria-pressed:border-text aria-pressed:bg-text aria-pressed:text-bg">{name}</button>
          ))}
        </div>
      </header>
      {sort === "latest" && config && (
        <div className="card py-4">
          <PostComposer
            key={write ? "write" : "idle"}
            autoFocus={write}
            config={config}
            rating={rating}
            onPosted={(post) => setPosts((old) => [post, ...old])}
          />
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
