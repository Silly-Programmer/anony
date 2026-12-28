"use client";

import type { ReactNode } from "react";
import { notify } from "@/shared/ui/toast";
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
export const card = "rounded-md border border-line bg-bg p-4 sm:p-5";
export const field = "min-h-11 w-full min-w-0 rounded-md border border-line bg-surface px-4 text-base";
export const danger = `button !bg-danger !text-bg ${big}`;
export const quietDanger = `button-quiet text-danger ${big}`;
export const when = (iso: string) => new Date(iso).toLocaleString();
export const shortId = (type: string, id: string) => `${type === "comment" ? "reply" : "post"}#${id.slice(-6)}`;

/** A row of actions: two to a line on a phone, side by side when there is room. */
export function Buttons({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">{children}</div>;
}

const tones = {
  danger: "bg-danger/10 text-danger",
  tag: "bg-tag/10 text-tag",
  plain: "bg-surface text-muted",
};

export function Badge({ tone = "plain", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return <span className={`inline-block rounded-xl px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

/** Pick one of a few views. */
export function Chips<T extends string>({ label, options, value, onChange }: {
  label: string; options: ReadonlyArray<readonly [T, string]>; value: T; onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-2 overflow-x-auto py-1">
      {options.map(([id, name]) => (
        <button key={id} aria-pressed={value === id} onClick={() => onChange(id)}
          className="button-quiet shrink-0 font-semibold aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-text">
          {name}
        </button>
      ))}
    </div>
  );
}

export function Empty({ children, loading }: { children: ReactNode; loading?: boolean }) {
  return <p role={loading ? "status" : undefined} className={`${card} text-center text-muted`}>{children}</p>;
}

const copy = (id: string) =>
  navigator.clipboard.writeText(id).then(() => notify("ID copied"), () => notify(id, "error"));

/** The text being judged, with what it replies to and where it lives. */
export function Quote({ content }: { content: Content | null }) {
  if (!content) return <p className="text-sm text-muted">This content has already been erased.</p>;
  const context = (label: string, text: string | null) =>
    text && <p className="line-clamp-3 border-l-2 border-line pl-2 text-sm break-words text-muted">{label}: {text}</p>;
  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-center gap-x-2 font-mono text-xs text-muted">
        <button type="button" onClick={() => copy(content.id)} title={`Copy ID ${content.id}`} className="min-h-8 cursor-pointer text-text underline decoration-dotted">
          {shortId(content.type, content.id)}
        </button>
        <span>{when(content.created_at)}</span>
        {content.deleted ? <span>deleted by author</span> : content.status !== "published" && <span>{content.status === "held" ? "hidden" : content.status}</span>}
        {content.public && <a className="ml-auto text-tag underline" href={`/post?id=${content.post_id}`} target="_blank" rel="noreferrer">Open on site</a>}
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
    </div>
  );
}
