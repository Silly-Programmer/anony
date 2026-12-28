"use client";

import { useEffect, useState } from "react";
import { apiGet, apiSend } from "@/shared/api-client";
import { big, Buttons, Quote, when, type Content, type TabProps } from "./shared";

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
const decide = (report: { target_type: string; target_id: string }, action: Action) =>
  apiSend("POST", "/v1/admin/decisions", { target_type: report.target_type, target_id: report.target_id, action });

export function ReportsTab({ act, busy, tick, fail, focus }: TabProps & { focus: string }) {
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

  if (!reports) return <p role="status" className="text-muted">Loading reports…</p>;
  if (!reports.length) return <p className="text-muted">No open reports.</p>;
  // The one named in an alert link comes first.
  const ordered = [...reports].sort((a, b) => Number(b.target_id === focus) - Number(a.target_id === focus));
  const chosen = reports.filter((r) => picked.includes(r.target_id) && r.content);

  const bulk = (action: "remove" | "dismiss") =>
    act(
      action === "remove" ? `${chosen.length} removed` : `${chosen.length} dismissed`,
      async () => {
        for (const report of chosen) await decide(report, action);
        setPicked([]);
      },
      `${action === "remove" ? "Remove" : "Dismiss"} ${chosen.length} selected?`,
    );

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">Showing {reports.length} of {total}</p>
      {chosen.length > 0 && (
        <div className="panel sticky top-2 z-10 space-y-2">
          <p className="text-sm">{chosen.length} selected</p>
          <Buttons>
            <button className={`button ${big}`} disabled={busy} onClick={() => bulk("remove")}>Remove selected</button>
            <button className={`button-quiet ${big}`} disabled={busy} onClick={() => bulk("dismiss")}>Dismiss selected</button>
          </Buttons>
        </div>
      )}
      {ordered.map((report) => (
        <article key={report.target_id} className={`panel space-y-3 ${report.urgent ? "border-danger" : ""} ${report.target_id === focus ? "outline-2 outline-accent" : ""}`}>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 shrink-0" checked={picked.includes(report.target_id)}
              onChange={() => setPicked((old) => (old.includes(report.target_id) ? old.filter((id) => id !== report.target_id) : [...old, report.target_id]))} />
            <span className={report.urgent ? "font-bold text-danger" : "text-muted"}>
              {report.urgent && "URGENT · "}{report.categories.join(", ").replaceAll("_", " ")} · {report.reports} {report.reports === 1 ? "report" : "reports"} · since {when(report.first_at)}
            </span>
          </label>
          <Quote content={report.content} />
          {report.content && (
            <Buttons>
              <button className={`button ${big}`} disabled={busy} onClick={() => act("Removed", () => decide(report, "remove"), "Remove this?")}>Remove</button>
              <button className={`button-quiet text-danger ${big}`} disabled={busy} onClick={() => act("Removed with a strike", () => decide(report, "strike"), "Remove this and give the author a strike?")}>Remove and strike</button>
              <button className={`button-quiet ${big}`} disabled={busy} onClick={() => act("Dismissed", () => decide(report, "dismiss"))}>Dismiss</button>
            </Buttons>
          )}
        </article>
      ))}
      {reports.length < total && limit < 1000 && (
        <button className={`button-quiet ${big}`} onClick={() => setLimit(limit + 50)}>Load more</button>
      )}
    </div>
  );
}
