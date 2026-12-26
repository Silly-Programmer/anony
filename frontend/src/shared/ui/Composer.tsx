"use client";

import { useState, type FormEvent } from "react";
import { errorText } from "@/shared/api-client";

export function Composer(props: {
  label: string;
  action: string;
  maxLength: number;
  autoFocus?: boolean;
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
    <form onSubmit={submit} className="rounded-(--radius) border border-line bg-surface p-3">
      <textarea
        aria-label={props.label}
        placeholder={props.label}
        value={text}
        autoFocus={props.autoFocus}
        onChange={(event) => setText(event.target.value)}
        rows={3}
        className="w-full resize-y bg-transparent outline-none focus-visible:outline-2"
      />
      <div className="flex items-center justify-between gap-3">
        <span className={`text-sm ${length > props.maxLength ? "text-danger" : "text-muted"}`}>
          {length} of {props.maxLength}
        </span>
        <button className="button" disabled={busy || !text.trim() || length > props.maxLength}>
          {busy ? "Sending…" : props.action}
        </button>
      </div>
      {problem && <p role="alert" className="mt-2 text-sm text-danger">{problem}</p>}
    </form>
  );
}
