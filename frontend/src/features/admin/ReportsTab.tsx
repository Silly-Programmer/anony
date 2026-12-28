"use client";

import { useEffect, useState } from "react";
import { apiGet, apiSend } from "@/shared/api-client";
import { timeAgo } from "@/shared/ui/time";
import { Badge, big, Buttons, card, danger, Empty, Quote, quietDanger, type Content, type TabProps } from "./shared";

interface Report {
  target_type: "post" | "comment";
  target_id: string;
  categories: string[];
  urgent: boolean;
  reports: number;
  first_at: string;
  content: Content | null;
}

type Action = "remove" | "strike" | "dismiss";
const target = (report: Report) => ({ target_type: report.target_type, target_id: report.target_id });
const decide = (report: Report, action: Action) => apiSend("POST", "/v1/admin/decisions", { ...target(report), action });
const name = (category: string) => (category.charAt(0).toUpperCase() + category.slice(1)).replaceAll("_", " ");

export function ReportsTab({ act, busy, tick, fail, focus, onErase }: TabProps & { focus: string; onErase: (id: string) => void }) {
  const [reports, setReports] = useState<Report[] | null>(null);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(50);
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    void apiGet<{ reports: Report[]; total: number }>(`/v1/admin/reports?limit=${limit}`).then((data) => {
      setReports(data.reports);
      setTotal(data.total);
      setPicked((old) => old.filter((id) => data.reports.some((r) => r.target_id === id)));
    }, fail);
  }, [limit, tick, fail]);

  if (!reports) return <Empty loading>Loading reports…</Empty>;
  if (!reports.length) return <Empty>No open reports.</Empty>;
  // The one named in an alert link comes first.
  const ordered = [...reports].sort((a, b) => Number(b.target_id === focus) - Number(a.target_id === focus));
  const chosen = reports.filter((r) => picked.includes(r.target_id) && r.content);

  const bulk = (action: "remove" | "dismiss") =>
    act(
      action === "remove" ? `${chosen.length} removed` : `${chosen.length} kept`,
      async () => {
        for (const report of chosen) await decide(report, action);
        setPicked([]);
      },
      `${action === "remove" ? "Remove" : "Keep"} ${chosen.length} selected?`,
    );

  return (
    <div className="space-y-3">
      {total > reports.length && <p className="text-sm text-muted">Showing {reports.length} of {total}</p>}
      {chosen.length > 0 && (
        <div className={`${card} sticky top-2 z-10 flex flex-wrap items-center justify-between gap-2 shadow-lg`}>
          <p className="text-sm font-semibold">{chosen.length} selected</p>
          <Buttons>
            <button className={`button-quiet ${big}`} disabled={busy} onClick={() => bulk("dismiss")}>Keep selected</button>
            <button className={danger} disabled={busy} onClick={() => bulk("remove")}>Remove selected</button>
          </Buttons>
        </div>
      )}
      {ordered.map((report) => (
        <article key={report.target_id} className={`${card} space-y-3 ${report.urgent ? "!border-danger" : ""} ${report.target_id === focus ? "outline-2 outline-accent" : ""}`}>
          <label className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2">
            <input type="checkbox" className="size-5 shrink-0 accent-accent" aria-label="Select this report" checked={picked.includes(report.target_id)}
              onChange={() => setPicked((old) => (old.includes(report.target_id) ? old.filter((id) => id !== report.target_id) : [...old, report.target_id]))} />
            {report.urgent && <Badge tone="danger">Urgent</Badge>}
            {report.categories.map((category) => <Badge key={category} tone={report.urgent ? "danger" : "tag"}>{name(category)}</Badge>)}
            <span className="ml-auto font-mono text-xs text-muted">{report.reports} {report.reports === 1 ? "report" : "reports"} · {timeAgo(report.first_at)}</span>
          </label>
          <Quote content={report.content} />
          {report.content && (
            <div className="border-t border-line pt-3">
              <Buttons>
                <button className={`button-quiet ${big}`} disabled={busy} onClick={() => act("Kept", () => decide(report, "dismiss"))}>Keep</button>
                <button className={`button-quiet ${big}`} disabled={busy} onClick={() => act("Author paused for 24 hours", () => apiSend("POST", "/v1/admin/pauses", { ...target(report), hours: 24 }), "Pause this author for 24 hours, without a strike?")}>Pause 24 h</button>
                <button className={quietDanger} disabled={busy} onClick={() => act("Removed", () => decide(report, "remove"), "Remove this?")}>Remove</button>
                <button className={quietDanger} disabled={busy} onClick={() => act("Removed with a strike", () => decide(report, "strike"), "Remove this and give the author a strike?")}>Remove and strike</button>
                <button className={`${danger} col-span-2`} disabled={busy} onClick={() => onErase(report.target_id)}>Delete forever…</button>
              </Buttons>
            </div>
          )}
        </article>
      ))}
      {reports.length < total && limit < 1000 && (
        <button className={`button-quiet ${big}`} onClick={() => setLimit(limit + 50)}>Load more</button>
      )}
    </div>
  );
}
