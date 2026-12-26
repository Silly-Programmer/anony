"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { errorText } from "@/shared/api-client";
import { applyFormat, type Format } from "@/shared/richtext/format";
import { RichText } from "@/shared/richtext/RichText";

const TOOLS: Array<[Format, ReactNode, string]> = [
  ["bold", <b key="b">B</b>, "Bold (Ctrl+B)"],
  ["italic", <i key="i">I</i>, "Italic (Ctrl+I)"],
  ["underline", <u key="u">U</u>, "Underline (Ctrl+U)"],
  ["strike", <s key="s">S</s>, "Strikethrough"],
  ["spoiler", "Spoiler", "Spoiler (hidden until tapped)"],
  ["highlight", <mark key="m" className="bg-accent/20 text-text">H</mark>, "Highlight"],
  ["sup", <span key="x">x²</span>, "Superscript"],
  ["heading", "Title", "Heading"],
  ["quote", "❝", "Quote"],
  ["bullet", "• List", "Bulleted list"],
  ["number", "1. List", "Numbered list"],
  ["code", "<>", "Inline code"],
  ["codeblock", "{ }", "Code block"],
  ["link", "Link", "Link"],
  ["divider", "—", "Divider line"],
];
/** How many buttons a phone shows before "More". */
const COMMON = 4;
const SHORTCUTS: Record<string, Format> = { b: "bold", i: "italic", u: "underline" };

export function Composer(props: {
  label: string;
  action: string;
  maxLength: number;
  autoFocus?: boolean;
  /** Smaller box for replies, with the formatting buttons behind "Aa". */
  compact?: boolean;
  /** Shown under the text, e.g. chosen images. */
  attachments?: ReactNode;
  /** Shown beside the send button. */
  options?: ReactNode;
  canSendEmpty?: boolean;
  onSubmit: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [preview, setPreview] = useState(false);
  const [tools, setTools] = useState(!props.compact);
  const [more, setMore] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const length = [...text].length;
  const ready = !busy && (text.trim().length > 0 || !!props.canSendEmpty) && length <= props.maxLength;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setProblem("");
    try {
      await props.onSubmit(text);
      setText("");
      setPreview(false);
    } catch (error) {
      setProblem(errorText(error));
    }
    setBusy(false);
  }

  function format(kind: Format) {
    const area = box.current;
    if (!area) return;
    const edit = applyFormat(text, area.selectionStart, area.selectionEnd, kind);
    setText(edit.value);
    requestAnimationFrame(() => { area.focus(); area.setSelectionRange(edit.start, edit.end); });
  }

  function keys(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!(event.ctrlKey || event.metaKey)) return;
    if (event.key === "Enter") event.currentTarget.form?.requestSubmit();
    const kind = SHORTCUTS[event.key.toLowerCase()];
    if (kind) { event.preventDefault(); format(kind); }
  }

  const toggle = "action !min-h-8 !min-w-8 max-sm:!px-1.5 text-xs font-semibold aria-pressed:bg-line aria-pressed:text-text";

  return (
    <form onSubmit={submit} className={`min-w-0 rounded-2xl ring-1 ring-line focus-within:ring-accent ${props.compact ? "bg-bg px-3 py-2" : "bg-surface p-3 sm:p-4"}`}>
      {tools && (
        // Buttons wrap onto new lines and are never cut off. Phones show the common ones until "More".
        <div role="toolbar" aria-label="Formatting" className="mb-2 flex flex-wrap items-center gap-0.5 border-b border-line pb-2">
          {TOOLS.map(([kind, face, name], index) => (
            <button key={kind} type="button" title={name} aria-label={name} disabled={preview} onClick={() => format(kind)}
              className={`${toggle} ${index >= COMMON && !more ? "max-sm:hidden" : ""}`}>{face}</button>
          ))}
          <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className={`${toggle} sm:hidden`}>{more ? "Less" : "More"}</button>
          <button type="button" aria-pressed={preview} onClick={() => setPreview(!preview)} className={`${toggle} ml-auto border border-line`}>Preview</button>
        </div>
      )}
      {preview ? (
        <div className="max-h-80 min-h-14 overflow-y-auto py-2">{text.trim() ? <RichText text={text} /> : <p className="text-muted">Nothing to preview yet.</p>}</div>
      ) : (
        <textarea
          ref={box}
          aria-label={props.label}
          placeholder={props.label}
          value={text}
          autoFocus={props.autoFocus}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={keys}
          rows={props.compact ? 1 : 3}
          className={`field-sizing-content max-h-80 w-full resize-none bg-transparent outline-none placeholder:text-muted focus-visible:outline-none ${props.compact ? "py-1 text-base" : "min-h-14 text-lg"}`}
        />
      )}
      {props.attachments}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {props.compact && <button type="button" aria-pressed={tools} aria-label="Formatting options" onClick={() => { setTools(!tools); setPreview(false); }} className={toggle}>Aa</button>}
        {props.options}
        <span className={`ml-auto text-sm tabular-nums ${length < props.maxLength * 0.8 ? "hidden " : ""}${length > props.maxLength ? "text-danger" : "text-muted"}`}>
          {length} of {props.maxLength}
        </span>
        <button className={`button ${length < props.maxLength * 0.8 ? "ml-auto" : ""}`} disabled={!ready}>{busy ? "Sending…" : props.action}</button>
      </div>
      {problem && <p role="alert" className="mt-2 w-full text-sm text-danger">{problem}</p>}
    </form>
  );
}
