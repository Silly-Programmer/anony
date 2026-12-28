"use client";

import { useEffect, useState, type FormEvent } from "react";
import { apiGet, apiSend } from "@/shared/api-client";
import { big, Buttons, card, danger, Empty, field, Quote, quietDanger, type Content, type TabProps } from "./shared";

export function ContentTab({ act, busy, tick, fail, initial, onErase }: TabProps & { initial: string; onErase: (id: string) => void }) {
  const [text, setText] = useState(initial);
  const [query, setQuery] = useState(initial);
  const [items, setItems] = useState<Content[] | null>(null);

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
      {!items && <Empty loading>Loading…</Empty>}
      {items?.length === 0 && <Empty>{query ? "Nothing with that ID or link." : "No posts yet."}</Empty>}
      {items?.map((item) => (
        <article key={item.id} className={`${card} space-y-3`}>
          <Quote content={item} />
          <div className="border-t border-line pt-3">
            <Buttons>
              {item.status !== "removed" && (
                <>
                  <button className={quietDanger} disabled={busy} onClick={() => act("Removed", remove(item, "remove"), "Remove this?")}>Remove</button>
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
