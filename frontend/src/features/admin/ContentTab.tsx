"use client";

import { useEffect, useState, type FormEvent } from "react";
import { apiGet, apiSend } from "@/shared/api-client";
import { big, Buttons, card, danger, Empty, field, Quote, quietDanger, type Content, type TabProps } from "./shared";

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
        <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Post ID or link" placeholder="Post ID or link" className={field} />
        <button className={`button ${big}`}>Search</button>
      </form>
      <label className="flex items-center gap-2 text-sm">
        Pause length
        <select value={hours} onChange={(e) => setHours(Number(e.target.value))} className="min-h-11 rounded-md border border-line bg-surface px-2">
          <option value={1}>1 hour</option><option value={24}>1 day</option><option value={168}>7 days</option><option value={720}>30 days</option>
        </select>
      </label>
      {!items && <Empty loading>Loading…</Empty>}
      {items?.length === 0 && <Empty>{query ? "Nothing with that ID or link." : "No posts yet."}</Empty>}
      {items?.map((item) => (
        <article key={item.id} className={`${card} space-y-3`}>
          <Quote content={item} />
          <div className="border-t border-line pt-3">
            <Buttons>
              <button className={`button-quiet ${big}`} disabled={busy} onClick={() => act("Author paused", () => apiSend("POST", "/v1/admin/pauses", { ...target(item), hours }), "Pause this author, without a strike?")}>Pause author</button>
              {item.status !== "removed" && (
                <>
                  <button className={quietDanger} disabled={busy} onClick={() => act("Removed", remove(item, "remove"), "Remove this?")}>Remove</button>
                  <button className={quietDanger} disabled={busy} onClick={() => act("Removed with a strike", remove(item, "strike"), "Remove this and give the author a strike?")}>Remove and strike</button>
                </>
              )}
              <button className={danger} disabled={busy} onClick={() => onErase(item.id)}>Delete forever…</button>
            </Buttons>
          </div>
        </article>
      ))}
    </div>
  );
}
