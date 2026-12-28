"use client";

import { useState, type FormEvent } from "react";
import { apiGet, apiSend, errorText } from "@/shared/api-client";
import { ConfirmDelete } from "@/shared/ui/ConfirmDelete";
import { big, Quote, type Content, type TabProps } from "./shared";

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Paste an ID or link, check what it is, then erase it. */
export function DeleteTab({ act, busy, fail, initial }: TabProps & { initial: string }) {
  const [text, setText] = useState(initial);
  const [found, setFound] = useState<Content | null>(null);
  const [message, setMessage] = useState("");
  const [asking, setAsking] = useState(false);

  async function find(event: FormEvent) {
    event.preventDefault();
    setFound(null);
    const id = UUID.exec(text)?.[0].toLowerCase();
    if (!id) return setMessage("That doesn’t contain a post or reply ID.");
    setMessage("Looking…");
    try {
      const { items } = await apiGet<{ items: Content[] }>(`/v1/admin/content?q=${id}`);
      const match = items.find((item) => item.id === id) ?? null;
      setFound(match);
      setMessage(match ? "" : "Nothing found. It may already be erased.");
    } catch (error) {
      setMessage(errorText(error));
      fail(error);
    }
  }

  const what = found?.type === "comment" ? "reply" : "post";
  const erase = (item: Content) =>
    act("Deleted for good", async () => {
      await apiSend("DELETE", `/v1/admin/content/${item.type}/${item.id}`);
      setFound(null);
      setText("");
      setMessage("Deleted. Nothing is left to show.");
    });

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">Delete forever</h2>
        <p className="text-sm text-muted">Erases the text, replies, likes, reports, strikes and image files. This can’t be undone.</p>
      </div>
      <form onSubmit={find} className="flex flex-wrap gap-2">
        <input value={text} onChange={(event) => { setText(event.target.value); setFound(null); setMessage(""); }}
          aria-label="Post or reply ID or link" placeholder="Paste a post ID, reply ID or post link"
          className="min-h-11 min-w-0 flex-1 basis-60 rounded-full border border-line bg-surface px-4 text-base" />
        <button className={`button ${big}`} disabled={!text.trim()}>Find</button>
      </form>
      {message && <p role="status" className="text-muted">{message}</p>}
      {found && (
        <article className="space-y-3 rounded-2xl border-2 border-danger p-4">
          <p className="text-sm font-bold text-danger">You are about to erase this {what}</p>
          <Quote content={found} />
          <button className={`button !bg-danger !text-bg w-full ${big}`} disabled={busy} onClick={() => setAsking(true)}>
            Delete this {what} forever
          </button>
        </article>
      )}
      {asking && found && <ConfirmDelete what={what} onClose={() => setAsking(false)} onConfirm={() => void erase(found)} />}
    </div>
  );
}
