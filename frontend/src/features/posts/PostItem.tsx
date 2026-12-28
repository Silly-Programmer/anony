"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { LikeButton } from "@/features/reactions/LikeButton";
import { ReportButton } from "@/features/reports/ReportButton";
import { Icon } from "@/shared/ui/Icon";
import { ConfirmDelete } from "@/shared/ui/ConfirmDelete";
import { apiSend, errorText } from "@/shared/api-client";
import { RichText } from "@/shared/richtext/RichText";
import { notify } from "@/shared/ui/toast";
import { absoluteTime, timeAgo, useNow } from "@/shared/ui/time";
import { Gallery } from "./Gallery";
import { hiddenPosts, hidePost, unhidePost } from "./hidden";
import type { Post } from "./types";

const NOTICES = {
  pending: "Checking your images. Only you can see this post until that is done.",
  held: "A moderator needs to review this post. Only you can see it until then. You can still open it to check details.",
  removed: "This post is no longer available.",
};

export function PostItem({ post, onDeleted, full, rank, moved }: { post: Post; onDeleted: () => void; full?: boolean; rank?: number; moved?: boolean }) {
  const [problem, setProblem] = useState("");
  const [confirming, setConfirming] = useState(false);
  // "earlier" posts take no space; one hidden just now leaves an Undo behind. Never applies to an opened post.
  const [hidden, setHidden] = useState<"no" | "now" | "earlier">(() => (!full && !post.mine && hiddenPosts().includes(post.id) ? "earlier" : "no"));
  const router = useRouter();
  const now = useNow();
  const published = post.status === "published";
  const href = `/post?id=${post.id}`;
  const article = useRef<HTMLElement>(null);

  useEffect(() => {
    // Lets the feed know which posts are currently on screen.
    const node = article.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (seen) => node.dispatchEvent(new CustomEvent("post-visibility", { detail: seen[0]?.isIntersecting ?? false, bubbles: true })),
      { threshold: 0.1 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hidden]);

  async function remove() {
    try {
      await apiSend("DELETE", `/v1/posts/${post.id}`);
      notify("Post deleted");
      window.dispatchEvent(new CustomEvent("post-deleted", { detail: { postId: post.id } }));
      onDeleted();
    } catch (error) {
      setProblem(errorText(error));
    }
  }

  // The whole card opens the post, except its own buttons and links, or when selecting text.
  function open(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (full || target.closest("a,button,select,dialog,[role=button]") || window.getSelection()?.toString()) return;
    router.push(href);
  }

  if (hidden === "earlier") return null;
  if (hidden === "now") {
    return (
      <p role="status" className="card flex items-center justify-between gap-2 py-3 text-sm text-muted">
        Post hidden in this browser.
        <button className="action" onClick={() => { unhidePost(post.id); setHidden("no"); }}>Undo</button>
      </p>
    );
  }

  return (
    <article ref={article} data-post-id={post.id} className="card flex gap-3 pt-4 pb-2 sm:gap-4 sm:pt-5">
      {rank && <span className={`font-mono text-sm ${rank === 1 ? "text-accent" : "text-muted"}`}>{String(rank).padStart(2, "0")}</span>}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="font-head font-bold">{post.name}</span>
          <Link href={href} className="font-mono text-xs text-muted hover:underline"><time dateTime={post.created_at} title={absoluteTime(post.created_at)}>{timeAgo(post.created_at, now)}</time></Link>
          {post.mine && <span className="font-mono text-xs text-accent">yours</span>}
          {post.nsfw && <span className="rounded-full border border-danger px-2 font-mono text-xs text-danger">18+</span>}
        </p>
        {post.status === "removed" ? (
          <div className="mt-2 space-y-2">
            <p role="status" className="panel text-sm text-muted">{NOTICES.removed}</p>
            {post.mine && (
              <button onClick={() => setConfirming(true)} className="action ml-auto" aria-label="Delete post"><Icon name="trash" /></button>
            )}
          </div>
        ) : (
          <>
            {!published && <p role="status" className="panel mt-2 text-sm text-muted">{NOTICES[post.status as keyof typeof NOTICES]}</p>}
            {moved && <p role="status" className="panel mt-2 text-sm text-muted">The image check moved this post to the <Link href="/nsfw" className="text-accent underline">18+ section</Link>.</p>}
            <div onClick={open} className={full ? "" : "cursor-pointer"}>
              {post.body && <RichText text={post.body} className={`mt-2 ${full ? "text-lg" : "max-h-48 overflow-hidden"}`} />}
              {!full && (post.body.length > 500 || post.body.split("\n").length > 8) && <Link href={href} className="text-sm text-accent">Read more</Link>}
              <Gallery images={post.images} sensitive={post.nsfw} />
            </div>
            <div className="-ml-2 mt-2 flex flex-wrap items-center gap-1 sm:gap-4">
              {published && <LikeButton target="posts" id={post.id} liked={post.liked} count={post.like_count} />}
              {published && !full && <Link href={href} className="action" aria-label={`Replies: ${post.reply_count}`}><Icon name="reply" />{post.reply_count}</Link>}
              {post.mine
                ? <button onClick={() => setConfirming(true)} className="action ml-auto" aria-label="Delete post"><Icon name="trash" /></button>
                : <ReportButton type="post" id={post.id} />}
              {!full && !post.mine && <button className="action text-sm" onClick={() => { hidePost(post.id); setHidden("now"); }}>Hide</button>}
            </div>
          </>
        )}
        {confirming && <ConfirmDelete what="post" onConfirm={remove} onClose={() => setConfirming(false)} />}
        {problem && <p role="alert" className="mt-2 text-sm text-danger">{problem}</p>}
      </div>
    </article>
  );
}