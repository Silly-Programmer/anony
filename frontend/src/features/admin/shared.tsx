"use client";

import type { ReactNode } from "react";
import { PostImages } from "./PostImages";

export interface Content {
  type: "post" | "comment";
  id: string;
  post_id: string;
  body: string;
  status: string;
  deleted: boolean;
  public: boolean;
  images: number;
  created_at: string;
  post_body: string | null;
  parent_body: string | null;
}

/** Runs one change at a time. `done` is shown when it works. */
export type Act = (done: string, change: () => Promise<unknown>, confirm?: string) => Promise<void>;

export interface TabProps {
  act: Act;
  busy: boolean;
  /** Changes whenever the lists should be read again. */
  tick: number;
  fail: (error: unknown) => void;
}

export const big = "min-h-11";
export const when = (iso: string) => new Date(iso).toLocaleString();

export function Buttons({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">{children}</div>;
}

/** The text being judged, with what it replies to and where it lives. */
export function Quote({ content }: { content: Content | null }) {
  if (!content) return <p className="text-sm text-muted">This content has already been erased.</p>;
  const context = (label: string, text: string | null) =>
    text && <p className="line-clamp-3 border-l-2 border-line pl-2 text-sm break-words text-muted">{label}: {text}</p>;
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">
        {content.type === "post" ? "Post" : "Reply"} · {when(content.created_at)}
        {content.deleted ? " · deleted by author" : content.status !== "published" && ` · ${content.status === "held" ? "hidden" : content.status}`}
      </p>
      {context("Post", content.type === "comment" ? content.post_body : null)}
      {context("Replying to", content.parent_body)}
      <p className="whitespace-pre-wrap break-words">{content.body || "(no text)"}</p>
      {content.images > 0 && (
        <>
          {content.type === "comment" && <p className="text-xs text-muted">Images on the post:</p>}
          <PostImages postId={content.post_id} count={content.images} />
        </>
      )}
      <p className="text-xs break-all text-muted">
        {content.public && <a className="mr-2 text-accent underline" href={`/post?id=${content.post_id}`} target="_blank" rel="noreferrer">Open on site</a>}
        ID {content.id}
      </p>
    </div>
  );
}
