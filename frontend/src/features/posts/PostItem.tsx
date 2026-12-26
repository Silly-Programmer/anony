"use client";

import Link from "next/link";
import { useState } from "react";
import { LikeButton } from "@/features/reactions/LikeButton";
import { ReportButton } from "@/features/reports/ReportButton";
import { Icon } from "@/shared/ui/Icon";
import { ConfirmDelete } from "@/shared/ui/ConfirmDelete";
import { apiSend, errorText } from "@/shared/api-client";
import { timeAgo } from "@/shared/ui/time";
import type { Post } from "./types";

export function PostItem({ post, onDeleted, full, rank }: { post: Post; onDeleted: () => void; full?: boolean; rank?: number }) {
  const [problem, setProblem] = useState("");
  const [confirming, setConfirming] = useState(false);

  async function remove() {
    try {
      await apiSend("DELETE", `/v1/posts/${post.id}`);
      onDeleted();
    } catch (error) {
      setProblem(errorText(error));
    }
  }

  return (
    <article className="card flex gap-4 pt-5 pb-2">
      {rank && <span className={`font-mono text-sm ${rank === 1 ? "text-accent" : "text-muted"}`}>{String(rank).padStart(2, "0")}</span>}
      <div className="min-w-0 flex-1">
      <p className="flex justify-between gap-3 font-mono text-xs text-muted">
        <span><time className="text-tag" dateTime={post.created_at}>{timeAgo(post.created_at)}</time>{post.mine && <span className="ml-2 text-accent">yours</span>}</span>
        <span>{post.reply_count} {post.reply_count === 1 ? "reply" : "replies"}</span>
      </p>
      {full ? (
        <p className="mt-2 whitespace-pre-wrap break-words font-head text-xl font-bold">{post.body}</p>
      ) : (
        <Link href={`/post?id=${post.id}`} className="mt-1 block break-words">
          <span className="line-clamp-2 font-head font-bold">{post.body.split("\n")[0]}</span>
          {post.body.includes("\n") && <span className="mt-1 line-clamp-4 whitespace-pre-wrap text-sm text-muted">{post.body.slice(post.body.indexOf("\n") + 1).trim()}</span>}
        </Link>
      )}
      <div className="-ml-2 mt-2 flex flex-wrap items-center gap-4">
        <LikeButton target="posts" id={post.id} liked={post.liked} count={post.like_count} />
        {!full && <Link href={`/post?id=${post.id}`} className="action" aria-label={`Replies: ${post.reply_count}`}><Icon name="reply" />{post.reply_count}</Link>}
        {post.mine ? <button onClick={() => setConfirming(true)} className="action ml-auto" aria-label="Delete post"><Icon name="trash" /></button> : <ReportButton type="post" id={post.id} />}
      </div>
      {confirming && <ConfirmDelete what="post" onConfirm={remove} onClose={() => setConfirming(false)} />}
      {problem && <p role="alert" className="mt-2 text-sm text-danger">{problem}</p>}
      </div>
    </article>
  );
}
