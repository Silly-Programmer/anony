"use client";

import { useEffect, useState } from "react";
import { LikeButton } from "@/features/reactions/LikeButton";
import { ReportButton } from "@/features/reports/ReportButton";
import { ConfirmDelete } from "@/shared/ui/ConfirmDelete";
import { apiSend, errorText } from "@/shared/api-client";
import { Composer } from "@/features/composer/Composer";
import { notify } from "@/shared/ui/toast";
import { RichText } from "@/shared/richtext/RichText";
import { absoluteTime, timeAgo, useNow } from "@/shared/ui/time";

export interface Comment {
  id: string;
  parent_id: string | null;
  depth: number;
  name: string | null;
  op: boolean;
  body: string | null;
  like_count: number;
  created_at: string;
  mine: boolean;
  liked: boolean;
}

interface Props {
  postId: string;
  comments: Comment[];
  maxLength: number;
  maxDepth: number;
  onChange: () => Promise<void>;
}

export function Thread(props: Props) {
  // A like on any comment in this thread refetches, keeping liked/like_count in sync.
  useEffect(() => {
    const onLike = (event: Event) => {
      const detail = (event as CustomEvent<{ target: string; id: string }>).detail;
      if (detail.target === "comments") void props.onChange();
    };
    window.addEventListener("like-changed", onLike);
    return () => window.removeEventListener("like-changed", onLike);
  }, [props.onChange]);
  return (
    <>
      <Reply {...props} label="Write a reply" />
      <List {...props} parent={null} />
    </>
  );
}

function Reply(props: Props & { label: string; parentId?: string; done?: () => void }) {
  return (
    <div className="my-3">
      <Composer
        compact
        draft={`reply:${props.postId}:${props.parentId ?? "top"}`}
        label={props.label}
        action="Reply"
        maxLength={props.maxLength}
        autoFocus={!!props.parentId}
        onSubmit={async (body) => {
          await apiSend("POST", `/v1/posts/${props.postId}/comments`, { body, parent_id: props.parentId });
          notify("Reply added");
          window.dispatchEvent(new CustomEvent("comment-added", { detail: { postId: props.postId } }));
          props.done?.();
          await props.onChange();
        }}
      />
    </div>
  );
}

function List(props: Props & { parent: string | null }) {
  const children = props.comments.filter((c) => c.parent_id === props.parent);
  return children.map((comment) => <Item key={comment.id} {...props} comment={comment} />);
}

function Item(props: Props & { comment: Comment }) {
  const { comment } = props;
  const [replying, setReplying] = useState(false);
  const [problem, setProblem] = useState("");
  const [confirming, setConfirming] = useState(false);
  const now = useNow();

  async function remove() {
    try {
      await apiSend("DELETE", `/v1/comments/${comment.id}`);
      notify("Reply deleted");
      await props.onChange();
    } catch (error) {
      setProblem(errorText(error));
    }
  }

  return (
    <div className={comment.depth > 0 ? "ml-2 border-l-2 border-line pl-3" : "card mb-3"}>
      <div className="py-3">
        <p className="text-sm text-muted">
          {comment.name && <span className="mr-2 font-head font-bold text-text">{comment.name}</span>}
          {comment.op && <span className="mr-2 rounded-full border border-line px-2 font-mono text-xs text-tag" title="Wrote the post">OP</span>}
          <time dateTime={comment.created_at} title={absoluteTime(comment.created_at)}>{timeAgo(comment.created_at, now)}</time>
          {comment.mine && <span className="ml-2 font-bold text-accent">Yours</span>}
        </p>
        {comment.body === null ? (
          <p className="italic text-muted">This reply was removed.</p>
        ) : (
          <>
            <RichText text={comment.body} />
            <div className="-ml-2 mt-1 flex flex-wrap items-center gap-4">
              <LikeButton target="comments" id={comment.id} liked={comment.liked} count={comment.like_count} />
              {comment.depth < props.maxDepth && (
                <button onClick={() => setReplying(!replying)} className="action">{replying ? "Cancel" : "Reply"}</button>
              )}
              {comment.mine ? <button onClick={() => setConfirming(true)} className="action">Delete</button> : <ReportButton type="comment" id={comment.id} />}
            </div>
          </>
        )}
        {replying && <Reply {...props} label="Reply to this" parentId={comment.id} done={() => setReplying(false)} />}
        {confirming && <ConfirmDelete what="reply" onConfirm={remove} onClose={() => setConfirming(false)} />}
      {problem && <p role="alert" className="text-sm text-danger">{problem}</p>}
      </div>
      <List {...props} parent={comment.id} />
    </div>
  );
}
