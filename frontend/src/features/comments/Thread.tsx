"use client";

import { useState } from "react";
import { LikeButton } from "@/features/reactions/LikeButton";
import { ReportButton } from "@/features/reports/ReportButton";
import { apiSend, errorText } from "@/shared/api-client";
import { Composer } from "@/shared/ui/Composer";
import { timeAgo } from "@/shared/ui/time";

export interface Comment {
  id: string;
  parent_id: string | null;
  depth: number;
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
  return (
    <>
      <Reply {...props} label="Write a reply" />
      <List {...props} parent={null} />
    </>
  );
}

function Reply(props: Props & { label: string; parentId?: string; done?: () => void }) {
  return (
    <div className="mt-3">
      <Composer
        label={props.label}
        action="Reply"
        maxLength={props.maxLength}
        autoFocus={!!props.parentId}
        onSubmit={async (body) => {
          await apiSend("POST", `/v1/posts/${props.postId}/comments`, { body, parent_id: props.parentId });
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

  async function remove() {
    if (!window.confirm("Delete this reply?")) return;
    try {
      await apiSend("DELETE", `/v1/comments/${comment.id}`);
      await props.onChange();
    } catch (error) {
      setProblem(errorText(error));
    }
  }

  return (
    <div className={comment.depth > 0 ? "ml-2 border-l-2 border-line pl-3" : "border-b border-line"}>
      <div className="py-3">
        <p className="text-sm text-muted">
          {timeAgo(comment.created_at)}
          {comment.mine && <span className="ml-2 font-bold text-accent">Yours</span>}
        </p>
        {comment.body === null ? (
          <p className="italic text-muted">This reply was removed.</p>
        ) : (
          <>
            <p className="whitespace-pre-wrap break-words">{comment.body}</p>
            <div className="mt-2 flex flex-wrap items-center gap-5">
              <LikeButton target="comments" id={comment.id} liked={comment.liked} count={comment.like_count} />
              {comment.depth < props.maxDepth && (
                <button onClick={() => setReplying(!replying)} className="action">{replying ? "Cancel" : "Reply"}</button>
              )}
              {comment.mine ? <button onClick={remove} className="action">Delete</button> : <ReportButton type="comment" id={comment.id} />}
            </div>
          </>
        )}
        {replying && <Reply {...props} label="Reply to this" parentId={comment.id} done={() => setReplying(false)} />}
        {problem && <p role="alert" className="text-sm text-danger">{problem}</p>}
      </div>
      <List {...props} parent={comment.id} />
    </div>
  );
}
