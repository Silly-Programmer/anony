"use client";

import { useCallback, useEffect, useState } from "react";
import { apiGet, apiSend, errorText } from "@/shared/api-client";
import { Composer } from "@/shared/ui/Composer";
import { PostItem } from "./PostItem";
import type { Post } from "./types";

interface Page {
  posts: Post[];
  next_cursor: string | null;
  max_text_length: number;
}

export function Feed({ sort, write }: { sort: "latest" | "popular"; write?: boolean }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [maxLength, setMaxLength] = useState(0);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState("");

  const load = useCallback(
    async (cursor?: string) => {
      setLoading(true);
      setProblem("");
      try {
        const page = await apiGet<Page>(`/v1/posts?sort=${sort}${cursor ? `&cursor=${cursor}` : ""}`);
        setPosts((old) => (cursor ? [...old, ...page.posts.filter((p) => !old.some((o) => o.id === p.id))] : page.posts));
        setNext(page.next_cursor);
        setMaxLength(page.max_text_length);
      } catch (error) {
        setProblem(errorText(error));
      }
      setLoading(false);
    },
    [sort],
  );

  useEffect(() => void load(), [load]);

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold tracking-tight">{sort === "latest" ? "Home" : "Popular"}</h1>
      {sort === "latest" && maxLength > 0 && (
        <Composer
          key={write ? "write" : "idle"}
          autoFocus={write}
          label="What do you want to say?"
          action="Post"
          maxLength={maxLength}
          onSubmit={async (body) => {
            const post = await apiSend<Post>("POST", "/v1/posts", { body });
            setPosts((old) => [post, ...old]);
          }}
        />
      )}
      <div className="mt-4">
        {posts.map((post) => (
          <PostItem key={post.id} post={post} onDeleted={() => setPosts((old) => old.filter((p) => p.id !== post.id))} />
        ))}
      </div>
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
