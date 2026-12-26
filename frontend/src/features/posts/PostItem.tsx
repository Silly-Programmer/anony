"use client";

import Link from "next/link";
import { useState } from "react";
import { LikeButton } from "@/features/reactions/LikeButton";
import { ReportButton } from "@/features/reports/ReportButton";
import { apiSend, errorText } from "@/shared/api-client";
import { timeAgo } from "@/shared/ui/time";
import type { Post } from "./types";

export function PostItem({ post, onDeleted, full }: { post: Post; onDeleted: () => void; full?: boolean }) {
  const [problem, setProblem] = useState("");

  async function remove() {
    if (!window.confirm("Delete this post?")) return;
    try {
      await apiSend("DELETE", `/v1/posts/${post.id}`);
      onDeleted();
    } catch (error) {
      setProblem(errorText(error));
    }
  }

  return (
    <article className="border-b border-line py-4">
      <p className="text-sm text-muted">
        <time dateTime={post.created_at}>{timeAgo(post.created_at)}</time>
        {post.mine && <span className="ml-2 font-bold text-accent">Yours</span>}
      </p>
      <p className={`mt-1 whitespace-pre-wrap break-words ${full ? "text-lg" : "line-clamp-[12]"}`}>{post.body}</p>
      <div className="mt-3 flex flex-wrap items-center gap-5">
        <LikeButton target="posts" id={post.id} liked={post.liked} count={post.like_count} />
        {!full && <Link href={`/post?id=${post.id}`} className="action">Replies {post.reply_count}</Link>}
        {post.mine ? <button onClick={remove} className="action">Delete</button> : <ReportButton type="post" id={post.id} />}
      </div>
      {problem && <p role="alert" className="mt-2 text-sm text-danger">{problem}</p>}
    </article>
  );
}
