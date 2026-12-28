"use client";

import { useEffect, useState } from "react";
import { apiGet, apiSend } from "@/shared/api-client";
import { big, Buttons, card, Chips, Empty, Quote, when, type Content, type TabProps } from "./shared";

interface Item {
  id: string;
  until?: string;
  keep_until?: string | null;
  categories?: string[];
  target_type?: "post" | "comment";
  target_id?: string;
  content?: Content | null;
}

const VIEWS = [["paused", "Paused authors"], ["preserved", "Held for legal reasons"], ["dismissed", "Kept after report"]] as const;
type View = (typeof VIEWS)[number][0];
const EMPTY: Record<View, string> = { paused: "Nobody is paused without a strike.", preserved: "Nothing is being held.", dismissed: "No dismissed reports." };

export function KeptTab({ act, busy, tick, fail }: TabProps) {
  const [view, setView] = useState<View>("paused");
  const [limit, setLimit] = useState(50);
  const [data, setData] = useState<{ view: View; items: Item[]; more: boolean } | null>(null);

  useEffect(() => {
    const load = view === "paused"
      ? apiGet<{ pauses: Item[] }>("/v1/admin/pauses").then((d) => ({ items: d.pauses, more: false }))
      : apiGet<{ items: Item[]; more: boolean }>(`/v1/admin/kept?view=${view}&limit=${limit}`);
    void load.then((d) => setData({ view, ...d }), fail);
  }, [view, limit, tick, fail]);

  const note = (item: Item) =>
    item.until ? `Paused until ${when(item.until)}`
      : item.keep_until ? `Held until ${when(item.keep_until)}`
        : `Reported as ${item.categories?.join(", ").replaceAll("_", " ")}`;

  return (
    <div className="space-y-3">
      <Chips label="What to show" options={VIEWS} value={view} onChange={(next) => { setView(next); setLimit(50); }} />
      {data?.view !== view ? (
        <Empty loading>Loading…</Empty>
      ) : (
        <>
          {!data.items.length && <Empty>{EMPTY[view]}</Empty>}
          {data.items.map((item) => (
            <article key={item.id} className={`${card} space-y-3`}>
              <p className="text-sm font-semibold text-muted">{note(item)}</p>
              {item.content ? (
              <Quote content={item.content} />
            ) : item.target_id ? (
              <p className="font-mono text-xs text-muted">
                {item.target_type === "comment" ? "reply" : "post"}#{item.target_id.slice(-6)}
              </p>
            ) : null}
              {view === "paused" && (
                <Buttons>
                  <button className={`button-quiet ${big}`} disabled={busy} onClick={() => act("Unpaused", () => apiSend("POST", `/v1/admin/pauses/${item.id}/lift`), "Let this author post again?")}>Unpause</button>
                </Buttons>
              )}
            </article>
          ))}
          {data.more && limit < 1000 && <button className={`button-quiet ${big}`} onClick={() => setLimit(limit + 50)}>Load more</button>}
        </>
      )}
    </div>
  );
}
