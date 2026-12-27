"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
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
      // A post deleted or removed elsewhere keeps its text on screen while it is open.
      if (error instanceof ApiError && error.status === 404 && detail) {
        setRemoved(true);
        return;
      }
      setProblem(error);
    }
  }, [id, detail]);

  useEffect(() => void load(), [load]);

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
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [pending, load]);

  return (
    <>
      <Link href="/" className="action -ml-2"><Icon name="back" />Back to Home</Link>
      {problem !== null && !detail && (
        <>
          <ErrorState error={problem} onRetry={load} />
          <p className="text-center text-sm"><Link href="/nsfw" className="text-muted underline">A sensitive post opens only after you confirm your age.</Link></p>
        </>
      )}
      {!detail && problem === null && <PostSkeletons count={2} />}
      {detail && detail.post.id === id && (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3">
          <div className="min-w-0">
            {removed && (
              <p role="status" className="panel mb-3 text-sm text-muted">This post is no longer available. You are seeing it only because it was open when it was removed.</p>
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