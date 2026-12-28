"use client";

import { useEffect, useState, type FormEvent } from "react";
import { apiGet, apiSend } from "@/shared/api-client";
import { big, Buttons, Quote, type Content, type TabProps } from "./shared";

export function ContentTab({ act, busy, tick, fail, initial, onErase }: TabProps & { initial: string; onErase: (id: string) => void }) {
  const [text, setText] = useState(initial);
  const [query, setQuery] = useState(initial);
  const [items, setItems] = useState<Content[] | null>(null);
  const [hours, setHours] = useState(24);

  useEffect(() => {
    void apiGet<{ items: Content[] }>(`/v1/admin/content?q=${encodeURIComponent(query)}`).then((d) => setItems(d.items), fail);
  }, [query, tick, fail]);

  const search = (event: FormEvent) => {
    event.preventDefault();
    setQuery(text.trim());
  };
  const target = (item: Content) => ({ target_type: item.type, target_id: item.id });
  const remove = (item: Content, action: string) => () => apiSend("POST", "/v1/admin/decisions", { ...target(item), action });

  return (
    <div className="space-y-3">
      <form onSubmit={search} className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Post ID or link" placeholder="Post ID or link"
          className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 text-base" />
        <button className={`button ${big}`}>Search</button>
      </form>
      <label className="flex items-center gap-2 text-sm">
        Pause length
        <select value={hours} onChange={(e) => setHours(Number(e.target.value))} className="min-h-11 rounded-lg border border-line bg-surface px-2">
          <option value={1}>1 hour</option><option value={24}>1 day</option><option value={168}>7 days</option><option value={720}>30 days</option>
        </select>
      </label>
      {!items && <p role="status" className="text-muted">Loading…</p>}
      {items?.length === 0 && <p className="text-muted">{query ? "Nothing with that ID or link." : "No posts yet."}</p>}
      {items?.map((item) => (
        <article key={item.id} className="panel space-y-3">
          <Quote content={item} />
          <Buttons>
            {item.status !== "removed" && (
              <>
                <button className={`button-quiet text-danger ${big}`} disabled={busy} onClick={() => act("Removed", remove(item, "remove"), "Remove this?")}>Remove</button>
                <button className={`button-quiet text-danger ${big}`} disabled={busy} onClick={() => act("Removed with a strike", remove(item, "strike"), "Remove this and give the author a strike?")}>Remove and strike</button>
              </>
            )}
            <button className={`button-quiet ${big}`} disabled={busy} onClick={() => act("Author paused", () => apiSend("POST", "/v1/admin/pauses", { ...target(item), hours }), "Pause this author, without a strike?")}>Pause author</button>
            <button className={`button-quiet text-danger ${big}`} disabled={busy} onClick={() => onErase(item.id)}>Delete forever…</button>
          </Buttons>
        </article>
      ))}
    </div>
  );
}
