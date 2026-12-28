"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/shared/api-client";
import { big, Buttons, Quote, when, type Content, type TabProps } from "./shared";

interface Item {
  type: string;
  id: string;
  keep_until: string | null;
  categories: string[];
  content: Content | null;
}

/** Read-only: what is held for legal reasons, and what was reported but dismissed. */
export function KeptTab({ tick, fail }: TabProps) {
  const [view, setView] = useState<"preserved" | "dismissed">("preserved");
  const [limit, setLimit] = useState(50);
  const [data, setData] = useState<{ view: string; items: Item[]; more: boolean } | null>(null);

  useEffect(() => {
    void apiGet<{ items: Item[]; more: boolean }>(`/v1/admin/kept?view=${view}&limit=${limit}`).then((d) => setData({ view, ...d }), fail);
  }, [view, limit, tick, fail]);

  return (
    <div className="space-y-3">
      <Buttons>
        {(["preserved", "dismissed"] as const).map((name) => (
          <button key={name} aria-pressed={view === name} onClick={() => { setView(name); setLimit(50); }}
            className={`button-quiet ${big} aria-pressed:border-accent aria-pressed:font-bold`}>
            {name === "preserved" ? "Held for legal reasons" : "Dismissed reports"}
          </button>
        ))}
      </Buttons>
      {data?.view !== view ? (
        <p role="status" className="text-muted">Loading…</p>
      ) : (
        <>
          {!data.items.length && <p className="text-muted">{view === "preserved" ? "Nothing is being held." : "No dismissed reports."}</p>}
          {data.items.map((item) => (
            <article key={item.id} className="panel space-y-3">
              <p className="text-sm text-muted">
                {item.keep_until ? `Held until ${when(item.keep_until)}` : `Dismissed · reported as ${item.categories.join(", ").replaceAll("_", " ")}`}
              </p>
              <Quote content={item.content} />
            </article>
          ))}
          {data.more && limit < 1000 && <button className={`button-quiet ${big}`} onClick={() => setLimit(limit + 50)}>Load more</button>}
        </>
      )}
    </div>
  );
}
