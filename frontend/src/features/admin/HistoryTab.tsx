"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/shared/api-client";
import { when, type TabProps } from "./shared";

interface Entry {
  id: string;
  admin: string;
  action: string;
  details: Record<string, unknown>;
  status: number | null;
  created_at: string;
}

function label({ action, details }: Entry): string {
  if (action === "sign in") return "Signed in";
  if (action.endsWith("/decisions")) return ({ remove: "Removed", strike: "Removed with a strike", dismiss: "Dismissed" })[String(details.action)] ?? "Decision";
  if (action.endsWith("/media/:id")) return `Image: ${details.action}`;
  if (action.endsWith("/violations/:id")) return details.accept ? "Lifted a strike" : "Declined an appeal";
  if (action.endsWith("/pauses/:id/lift")) return "Unpaused an author";
  if (action.endsWith("/pauses")) return `Paused an author for ${details.hours} h`;
  if (action.endsWith("/announcement")) return details.message ? `Notice: ${details.message}` : "Removed the notice";
  return action;
}

const subject = ({ details }: Entry) =>
  details.target_id ? `${details.target_type} ${details.target_id}` : details.id ? String(details.id) : "";

export function HistoryTab({ tick, fail }: TabProps) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(100);

  useEffect(() => {
    void apiGet<{ entries: Entry[] }>(`/v1/admin/audit?limit=${limit}`).then((d) => setEntries(d.entries), fail);
  }, [limit, tick, fail]);

  if (!entries) return <p role="status" className="text-muted">Loading history…</p>;
  const shown = entries.filter((e) => `${label(e)} ${subject(e)} ${e.admin}`.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="space-y-3">
      <input value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter history" placeholder="Filter by action, ID or admin"
        className="min-h-11 w-full rounded-full border border-line bg-surface px-4 text-base" />
      <ul className="panel divide-y divide-line text-sm">
        {shown.map((entry) => (
          <li key={entry.id} className="py-2">
            <p className="break-words">
              {label(entry)}
              {entry.status !== null && entry.status >= 400 && <strong className="text-danger"> · failed ({entry.status})</strong>}
            </p>
            <p className="text-xs break-all text-muted">{when(entry.created_at)} · {entry.admin}{subject(entry) && ` · ${subject(entry)}`}</p>
          </li>
        ))}
        {!shown.length && <li className="py-2 text-muted">Nothing matches.</li>}
      </ul>
      {entries.length >= limit && limit < 1000 && <button className="button-quiet min-h-11" onClick={() => setLimit(limit + 100)}>Load older</button>}
    </div>
  );
}
