"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState , useRef} from "react";
import { Thread, type Comment } from "@/features/comments/Thread";
import { Icon } from "@/shared/ui/Icon";
import { ApiError, apiGet } from "@/shared/api-client";
import { ErrorState, PostSkeletons } from "@/shared/ui/states";
import { PostItem } from "./PostItem";
import type { Post } from "./types";

interface Detail {
  post: Post;
  comments: Comment[];
  replies_enabled: boolean;
  max_text_length: number;
  max_depth: number;
}

export function PostPage() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [problem, setProblem] = useState<unknown>(null);
  const [removed, setRemoved] = useState(false);

  const load = useCallback(async () => {
    try {
      setDetail(await apiGet<Detail>(`/v1/posts/${encodeURIComponent(id)}`));
      setProblem(null);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        // Drop the post from every cached feed immediately so Back to Home is clean.
        window.dispatchEvent(new CustomEvent("post-deleted", { detail: { postId: id } }));
        if (detail) {
          setRemoved(true);
          return;
        }
      }
      setProblem(error);
    }
  }, [id, detail]);

  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    if (!id) return;
    void load();
  }, [load, id]);

  // Bump the count on screen the moment a reply is posted, before the refetch settles.
  useEffect(() => {
    const onComment = (event: Event) => {
      const postId = (event as CustomEvent<{ postId: string }>).detail.postId;
      if (postId !== id) return;
      setDetail((current) =>
        current ? { ...current, post: { ...current.post, reply_count: current.post.reply_count + 1 } } : current,
      );
    };
    window.addEventListener("comment-added", onComment);
    return () => window.removeEventListener("comment-added", onComment);
  }, [id]);

  // A like on this post keeps its count fresh if the reader navigates back and forth.
  useEffect(() => {
    const onLike = (event: Event) => {
      const { target, id: postId, liked, count } = (event as CustomEvent<{
        target: "posts" | "comments"; id: string; liked: boolean; count: number;
      }>).detail;
      // Keep the post or reply up to date without fetching the thread again.
      setDetail((current) => {
        if (!current) return current;
        const patch = { liked, like_count: Math.max(0, count) };
        if (target === "comments") return { ...current, comments: current.comments.map((c) => (c.id === postId ? { ...c, ...patch } : c)) };
        return postId === id ? { ...current, post: { ...current.post, ...patch } } : current;
      });
    };
    window.addEventListener("like-changed", onLike);
    return () => window.removeEventListener("like-changed", onLike);
  }, [id]);

  // Check again when the reader comes back to this tab, so a deletion elsewhere is noticed.
  useEffect(() => {
    const wake = () => {
      if (document.visibilityState === "visible" && navigator.onLine !== false) void load();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
    };
  }, [load]);

  const pending = detail?.post.status === "pending";

  // Pending posts: poll every 4s while the image check is running.
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [pending, load]);

  // New replies and post changes arrive over the shared SSE stream. The effect
  // depends only on the post id (and whether we are waiting on images), so a
  // successful refetch does not tear the connection down and drop events.
  useEffect(() => {
    if (!detail || pending) return;
    const stream = new EventSource("/api/v1/reactions/stream");
    stream.onmessage = (message) => {
      let data: { type?: string; id?: string; postId?: string };
      try { data = JSON.parse(message.data); } catch { return; }
      if (data.type === "comment-new" && data.postId === id) void loadRef.current();
      else if ((data.type === "post-changed" || data.type === "post-removed") && data.id === id) void loadRef.current();
    };
    return () => stream.close();
  }, [detail?.post.id, pending, id]);

  return (
    <>
      <Link href="/" className="action -ml-2"><Icon name="back" />Back to Home</Link>
      {problem !== null && !detail && (
        <>
          <ErrorState error={problem} onRetry={load} />
          {problem instanceof ApiError && problem.code === "age_gate" && (
            <p className="text-center text-sm"><Link href="/nsfw" className="text-muted underline">Go to the 18+ section to confirm your age.</Link></p>
          )}
        </>
      )}
      {!detail && problem === null && <PostSkeletons count={2} />}
      {detail && detail.post.id === id && (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3">
          <div className="min-w-0">
            {removed && (
              <p role="status" className="panel mb-3 text-sm text-muted">This post is no longer available. You are seeing it only because it was open when it was removed.</p>
            )}
            {detail.post.status === "held" && (
              <p role="status" className="panel mb-3 text-sm text-muted">
                This post is waiting for a moderator to review its image. No one else can see it yet. If you delete it now, it will not be reviewed.
              </p>
            )}
            <PostItem post={removed ? { ...detail.post, status: "removed" } : detail.post} full onDeleted={() => router.push("/")} />
          </div>
          <div>
            {detail.replies_enabled && !removed && (
              <Thread postId={id} comments={detail.comments} maxLength={detail.max_text_length} maxDepth={detail.max_depth} onChange={load} />
            )}
          </div>
        </div>
      )}
    </>
  );
}