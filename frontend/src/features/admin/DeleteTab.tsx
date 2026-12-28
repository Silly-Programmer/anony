"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiGet, apiSend, errorText } from "@/shared/api-client";
import { ConfirmDelete } from "@/shared/ui/ConfirmDelete";
import { Icon } from "@/shared/ui/Icon";
import { big, card, danger, field, Quote, type Content, type TabProps } from "./shared";

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Paste an ID or link, check what it is, then erase it. */
export function DeleteTab({ act, busy, fail, initial }: TabProps & { initial: string }) {
  const [text, setText] = useState(initial);
  const [found, setFound] = useState<Content | null>(null);
  const [message, setMessage] = useState("");
  const [asking, setAsking] = useState(false);

  const find = useCallback(async (value: string) => {
    setFound(null);
    const id = UUID.exec(value)?.[0].toLowerCase();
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
  }, [fail]);

  // Arriving from a report or the content list: show the item straight away.
  useEffect(() => {
    if (initial) void find(initial);
  }, [initial, find]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void find(text);
  };
  const what = found?.type === "comment" ? "reply" : "post";
  const erase = (item: Content) =>
    act("Deleted for good", async () => {
      await apiSend("DELETE", `/v1/admin/content/${item.type}/${item.id}`);
      setFound(null);
      setText("");
      setMessage("Deleted. Nothing is left to show.");
    });

  return (
    <div className={`${card} space-y-4`}>
      <div className="border-b border-line pb-4">
        <h2 className="flex items-center gap-2 font-head text-lg font-bold"><span className="text-danger"><Icon name="trash" /></span>Delete forever</h2>
        <p className="text-sm text-muted">Erases the text, replies, likes, reports, strikes and image files. This can’t be undone.</p>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <input value={text} onChange={(event) => { setText(event.target.value); setFound(null); setMessage(""); }}
          aria-label="Post or reply ID or link" placeholder="Paste an ID or link" className={`${field} font-mono`} />
        <button className={`button !bg-text !text-bg ${big}`} disabled={!text.trim()}>Find</button>
      </form>
      {message && <p role="status" className="text-muted">{message}</p>}
      {found && (
        <article className="space-y-3 rounded-md border border-line bg-surface p-4">
          <Quote content={found} />
          <div className="flex flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted">You are about to erase this {what}.</p>
            <button className={danger} disabled={busy} onClick={() => setAsking(true)}>Delete this {what} forever</button>
          </div>
        </article>
      )}
      {asking && found && <ConfirmDelete what={what} onClose={() => setAsking(false)} onConfirm={() => void erase(found)} />}
    </div>
  );
}
