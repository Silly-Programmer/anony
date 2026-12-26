"use client";

import { useCallback, useEffect, useState } from "react";
import { apiGet, errorText } from "@/shared/api-client";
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

export function Feed({ sort, write, rating = "general" }: { sort: "latest" | "popular"; write?: boolean; rating?: "general" | "nsfw" }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [config, setConfig] = useState<FeedConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<keyof typeof filters>("All");

  const load = useCallback(
    async (cursor?: string) => {
      setLoading(true);
      setProblem("");
      try {
        const page = await apiGet<Page>(`/v1/posts?sort=${sort}&rating=${rating}${cursor ? `&cursor=${cursor}` : ""}`);
        setPosts((old) => (cursor ? [...old, ...page.posts.filter((p) => !old.some((o) => o.id === p.id))] : page.posts));
        setNext(page.next_cursor);
      } catch (error) {
        setProblem(errorText(error));
      }
      setLoading(false);
    },
    [sort, rating],
  );

  useEffect(() => void load(), [load]);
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
      <div>
        {shown.map((post, index) => (
          <PostItem key={post.id} moved={rating === "general" && post.nsfw} rank={sort === "popular" ? index + 1 : undefined} post={post} onDeleted={() => setPosts((old) => old.filter((p) => p.id !== post.id))} />
        ))}
      </div>
      {!loading && posts.length > 0 && shown.length === 0 && <p className="py-4 text-muted">No loaded posts match.</p>}
      {loading && <p role="status" className="py-4 text-muted">Loading posts…</p>}
      {problem && <p role="alert" className="py-4 text-danger">{problem}</p>}
      {!loading && !problem && posts.length === 0 && (
        <p className="py-4 text-muted">{sort === "latest" ? "No posts yet. Write the first one." : "Nothing popular in the last two days."}</p>
      )}
      {!loading && (problem || next) && (
        <button className="button-quiet mt-4" onClick={() => load(next ?? undefined)}>
          {problem ? "Try again" : "Load older posts"}
        </button>
      )}
    </>
  );
}
