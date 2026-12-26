"use client";

import { useState, type FormEvent } from "react";
import { errorText } from "@/shared/api-client";

export function Composer(props: {
  label: string;
  action: string;
  maxLength: number;
  autoFocus?: boolean;
  /** One line with the button beside it, for replies. */
  compact?: boolean;
  onSubmit: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const length = [...text].length;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      await props.onSubmit(text);
      setText("");
    } catch (error) {
      setProblem(errorText(error));
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className={`rounded-2xl ring-1 ring-line focus-within:ring-accent ${props.compact ? "flex flex-wrap items-end gap-x-2 bg-bg py-1.5 pr-1.5 pl-4" : "bg-surface p-4"}`}>
      <textarea
        aria-label={props.label}
        placeholder={props.label}
        value={text}
        autoFocus={props.autoFocus}
        onChange={(event) => setText(event.target.value)}
        rows={props.compact ? 1 : 2}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !busy && text.trim() && length <= props.maxLength) event.currentTarget.form?.requestSubmit();
        }}
        className={`field-sizing-content max-h-80 resize-none bg-transparent outline-none placeholder:text-muted focus-visible:outline-none ${props.compact ? "min-w-0 flex-1 py-2 text-base" : "min-h-14 w-full text-lg"}`}
      />
      <div className={`flex items-center gap-3 ${props.compact ? "" : "justify-between"}`}>
        <span className={`text-sm tabular-nums ${length < props.maxLength * 0.8 ? (props.compact ? "hidden " : "invisible ") : ""}${length > props.maxLength ? "text-danger" : "text-muted"}`}>
          {length} of {props.maxLength}
        </span>
        <button className="button" disabled={busy || !text.trim() || length > props.maxLength}>
          {busy ? "Sending…" : props.action}
        </button>
      </div>
      {problem && <p role="alert" className="mt-2 w-full text-sm text-danger">{problem}</p>}
    </form>
  );
}
