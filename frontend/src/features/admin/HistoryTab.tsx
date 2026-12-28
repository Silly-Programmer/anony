"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/shared/api-client";
import { Icon } from "@/shared/ui/Icon";
import { Badge, big, card, Empty, field, shortId, when, type TabProps } from "./shared";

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
  if (action.startsWith("DELETE ") && action.includes("/content/")) return "Deleted forever";
  if (action.endsWith("/decisions")) return ({ remove: "Removed", strike: "Removed with a strike", dismiss: "Kept" })[String(details.action)] ?? "Decision";
  if (action.endsWith("/media/:id")) return `Image: ${details.action}`;
  if (action.endsWith("/violations/:id")) return details.accept ? "Lifted a strike" : "Declined an appeal";
  if (action.endsWith("/pauses/:id/lift")) return "Unpaused an author";
  if (action.endsWith("/pauses")) return `Paused an author for ${details.hours} h`;
  if (action.endsWith("/announcement")) return details.message ? "Published a notice" : "Removed the notice";
  return action;
}

const subject = ({ details }: Entry) =>
  details.target_id ? `${details.target_type} ${details.target_id}` : details.id ? String(details.id) : "";

const shown_subject = ({ details }: Entry) =>
  details.target_id ? shortId(String(details.target_type), String(details.target_id)) : details.id ? `#${String(details.id).slice(-6)}` : "";

const notice = ({ details }: Entry) => (typeof details.message === "string" ? details.message : "");

const tone = (text: string) => (/^(Removed|Deleted)|reject/i.test(text) ? "danger" : /^(Kept|Unpaused|Lifted)|approve/i.test(text) ? "tag" : "plain");


export function HistoryTab({ tick, fail }: TabProps) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(100);

  useEffect(() => {
    void apiGet<{ entries: Entry[] }>(`/v1/admin/audit?limit=${limit}`).then((d) => setEntries(d.entries), fail);
  }, [limit, tick, fail]);

  if (!entries) return <Empty loading>Loading history…</Empty>;
  const shown = entries.filter((e) => `${label(e)} ${notice(e)} ${subject(e)} ${e.admin}`.toLowerCase().includes(filter.toLowerCase()));
  const cell = "border-t border-line px-3 py-2 text-left align-top";

  return (
    <div className="space-y-3">
      <input value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter history" placeholder="Filter by action, ID or admin" className={field} />
      <div className={`${card} !p-0`}>
        <h2 className="flex items-center gap-2 p-4 font-head text-lg font-bold"><Icon name="history" />Moderation history</h2>
        <table className="w-full table-fixed text-sm">
          <thead className="bg-surface text-xs text-muted">
            <tr>
              <th className={`${cell} w-28 sm:w-44`}>Time</th><th className={cell}>Action</th>
              <th className={`${cell} w-28 sm:w-36`}>Target</th><th className={`${cell} hidden sm:table-cell sm:w-28`}>By</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((entry) => (
              <tr key={entry.id}>
                <td className={`${cell} font-mono text-xs text-muted`}>{when(entry.created_at)}</td>
                <td className={`${cell} break-words`}>
                  <Badge tone={tone(label(entry))}>{label(entry)}</Badge>
                  {notice(entry) && <p className="mt-1 text-muted">{notice(entry)}</p>}
                  {entry.status !== null && entry.status >= 400 && <strong className="block text-danger">failed ({entry.status})</strong>}
                </td>
                <td className={`${cell} font-mono text-xs break-words`} title={subject(entry)}>{shown_subject(entry)}</td>
                <td className={`${cell} hidden break-words text-muted sm:table-cell`}>{entry.admin}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="border-t border-line p-4 text-muted">Nothing matches.</p>}
      </div>
      {entries.length >= limit && limit < 1000 && <button className={`button-quiet ${big}`} onClick={() => setLimit(limit + 100)}>Load older</button>}
    </div>
  );
}
