"use client";

import { useState, type ReactNode } from "react";
import { parseBlocks, type Inline } from "./parse";

function Spoiler({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false);
  if (shown) return <span className="rounded bg-line px-1">{children}</span>;
  const reveal = () => setShown(true);
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label="Spoiler. Press to reveal."
      onClick={(event) => { event.preventDefault(); event.stopPropagation(); reveal(); }}
      onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); reveal(); } }}
      className="cursor-pointer rounded bg-muted px-1 select-none"
    >
      <span aria-hidden inert className="invisible">{children}</span>
    </span>
  );
}

function inline(nodes: Inline[]): ReactNode {
  return nodes.map((node, key) => {
    switch (node.type) {
      case "text": return node.value;
      case "code": return <code key={key} className="rounded bg-line px-1 font-mono text-[0.9em]">{node.value}</code>;
      case "link": return <a key={key} href={node.href} target="_blank" rel="noopener noreferrer nofollow ugc" referrerPolicy="no-referrer" className="text-accent underline">{inline(node.children)}</a>;
      case "bold": return <strong key={key}>{inline(node.children)}</strong>;
      case "italic": return <em key={key}>{inline(node.children)}</em>;
      case "underline": return <u key={key}>{inline(node.children)}</u>;
      case "strike": return <s key={key}>{inline(node.children)}</s>;
      case "highlight": return <mark key={key} className="rounded bg-accent/20 px-0.5 text-text">{inline(node.children)}</mark>;
      case "sup": return <sup key={key}>{inline(node.children)}</sup>;
      case "spoiler": return <Spoiler key={key}>{inline(node.children)}</Spoiler>;
    }
  });
}

export function RichText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`min-w-0 space-y-2 wrap-anywhere ${className}`}>
      {parseBlocks(text).map((block, key) => {
        switch (block.type) {
          case "paragraph": return <p key={key} className="whitespace-pre-wrap">{inline(block.children)}</p>;
          case "heading": return <p key={key} role="heading" aria-level={2} className="font-head text-[1.25em] font-bold">{inline(block.children)}</p>;
          case "quote": return <blockquote key={key} className="border-l-2 border-accent pl-3 whitespace-pre-wrap text-muted">{inline(block.children)}</blockquote>;
          case "codeblock": return <pre key={key} className="overflow-x-auto rounded-md border border-line bg-surface p-3 font-mono text-sm"><code>{block.value}</code></pre>;
          case "divider": return <hr key={key} className="border-line" />;
          case "list": {
            const List = block.ordered ? "ol" : "ul";
            return <List key={key} className={`pl-5 ${block.ordered ? "list-decimal" : "list-disc"}`}>{block.items.map((item, i) => <li key={i}>{inline(item)}</li>)}</List>;
          }
        }
      })}
    </div>
  );
}
