"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Thread, type Comment } from "@/features/comments/Thread";
import { apiGet, errorText } from "@/shared/api-client";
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
  const [problem, setProblem] = useState("");

  const load = useCallback(async () => {
    try {
      setDetail(await apiGet<Detail>(`/v1/posts/${encodeURIComponent(id)}`));
      setProblem("");
    } catch (error) {
      setProblem(errorText(error));
    }
  }, [id]);

  useEffect(() => void load(), [load]);

  return (
    <>
      <Link href="/" className="action">Back to Home</Link>
      {problem && <p role="alert" className="py-4 text-danger">{problem}</p>}
      {!detail && !problem && <p role="status" className="py-4 text-muted">Loading…</p>}
      {detail && detail.post.id === id && (
        <>
          <PostItem post={detail.post} full onDeleted={() => router.push("/")} />
          {detail.replies_enabled && (
            <Thread postId={id} comments={detail.comments} maxLength={detail.max_text_length} maxDepth={detail.max_depth} onChange={load} />
          )}
        </>
      )}
    </>
  );
}
