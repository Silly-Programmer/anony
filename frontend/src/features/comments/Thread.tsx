"use client";

import { useEffect, useRef, useState } from "react";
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
  // "Continue this thread" shows one reply and what is under it, starting again at the left edge.
  const [focus, setFocus] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>("oldest");
  useEffect(() => {
    try {
      const saved = localStorage.getItem("reply-sort");
      if (saved === "newest" || saved === "top") setSort(saved);
    } catch {
      // Storage is blocked: the default order is used.
    }
  }, []);
  function choose(value: Sort) {
    scores.current.clear();
    setSort(value);
    try {
      localStorage.setItem("reply-sort", value);
    } catch {
      // Not remembered, still applied.
    }
  }
  // Likes as first seen, so liking a reply does not move it from under your finger.
  const scores = useRef(new Map<string, number>());
  for (const c of props.comments) if (!scores.current.has(c.id)) scores.current.set(c.id, c.like_count);
  const comments =
    sort === "newest" ? [...props.comments].reverse()
    : sort === "top" ? [...props.comments].sort((a, b) => scores.current.get(b.id)! - scores.current.get(a.id)!)
    : props.comments;
  const view = { ...props, comments };
  const root = props.comments.find((c) => c.id === focus);
  const open = (id: string | null) => {
    setFocus(id);
    window.requestAnimationFrame(() => document.getElementById("thread")?.scrollIntoView());
  };
  return (
    <div id="thread">
      {root ? (
        <>
          <button onClick={() => open(null)} className="action my-2">← Back to all replies</button>
          {root.parent_id && <button onClick={() => open(root.parent_id)} className="action my-2 ml-3">Up one level</button>}
          <Item {...view} comment={root} base={root.depth} open={open} />
        </>
      ) : (
        <>
          <Reply {...props} label="Write a reply" />
          {props.comments.length > 1 && (
            <label className="mb-2 flex items-center justify-end gap-2 text-sm text-muted">
              Sort
              <select value={sort} onChange={(event) => choose(event.target.value as Sort)} className="rounded-full border border-line bg-surface px-3 py-1 text-text">
                <option value="oldest">Oldest</option>
                <option value="newest">Newest</option>
                <option value="top">Top</option>
              </select>
            </label>
          )}
          <List {...view} parent={null} base={0} open={open} />
        </>
      )}
    </div>
  );
}

type Sort = "oldest" | "newest" | "top";

/** Levels drawn before the rest of a chain moves behind "Continue this thread". */
const LEVELS = 5;
interface View {
  base: number;
  open: (id: string) => void;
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

function List(props: Props & View & { parent: string | null }) {
  const children = props.comments.filter((c) => c.parent_id === props.parent);
  return children.map((comment) => <Item key={comment.id} {...props} comment={comment} />);
}

function Item(props: Props & View & { comment: Comment }) {
  const { comment } = props;
  const [replying, setReplying] = useState(false);
  const [problem, setProblem] = useState("");
  const [confirming, setConfirming] = useState(false);
  const now = useNow();
  const [collapsed, setCollapsed] = useState(false);
  const replies = props.comments.filter((c) => c.parent_id === comment.id).length;
  const level = comment.depth - props.base;

  async function remove() {
    try {
      await apiSend("DELETE", `/v1/comments/${comment.id}`);
      notify("Reply deleted");
      window.dispatchEvent(new CustomEvent("comment-removed", { detail: { postId: props.postId } }));
      await props.onChange();
    } catch (error) {
      setProblem(errorText(error));
    }
  }

  return (
    <div className={level > 0 ? "ml-1 border-l-2 border-line pl-2 sm:ml-2 sm:pl-3" : "card mb-3"}>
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
        {replies > 0 && level < LEVELS && (
          <button onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed} className="action text-sm">
            {collapsed ? `Show replies (${replies})` : "Hide replies"}
          </button>
        )}
      </div>
      {replies > 0 && level >= LEVELS ? (
        <button onClick={() => props.open(comment.id)} className="action mb-2 text-accent">Continue this thread →</button>
      ) : (
        !collapsed && <List {...props} parent={comment.id} />
      )}
    </div>
  );
}
