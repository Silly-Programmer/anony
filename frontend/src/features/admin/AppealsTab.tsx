"use client";

import { useEffect, useState } from "react";
import { apiGet, apiSend } from "@/shared/api-client";
import { big, Buttons, Quote, when, type Content, type TabProps } from "./shared";

interface Violation {
  id: string;
  reason: string;
  created_at: string;
  paused_until: string | null;
  appeal: string | null;
  appeal_text: string | null;
  content: Content | null;
}
interface Pause {
  id: string;
  until: string;
  content: Content | null;
}

export function AppealsTab({ act, busy, tick, fail }: TabProps) {
  const [violations, setViolations] = useState<Violation[] | null>(null);
  const [pauses, setPauses] = useState<Pause[]>([]);

  useEffect(() => {
    void apiGet<{ violations: Violation[] }>("/v1/admin/violations").then((d) => setViolations(d.violations), fail);
    void apiGet<{ pauses: Pause[] }>("/v1/admin/pauses").then((d) => setPauses(d.pauses), fail);
  }, [tick, fail]);

  if (!violations) return <p role="status" className="text-muted">Loading…</p>;
  const close = (id: string, accept: boolean) => () => apiSend("POST", `/v1/admin/violations/${id}`, { accept });

  return (
    <div className="space-y-3">
      <h2 className="font-head font-bold">Strikes and appeals</h2>
      {!violations.length && <p className="text-muted">No active strikes.</p>}
      {violations.map((v) => (
        <article key={v.id} className={`panel space-y-3 ${v.appeal === "open" ? "border-accent" : ""}`}>
          <p className="text-sm">{v.reason} · {when(v.created_at)}{v.appeal && ` · appeal ${v.appeal}`}</p>
          {v.appeal_text && <p className="whitespace-pre-wrap break-words"><strong>Appeal:</strong> {v.appeal_text}</p>}
          <Quote content={v.content} />
          <Buttons>
            <button className={`button-quiet ${big}`} disabled={busy} onClick={() => act("Strike lifted", close(v.id, true), "Lift this strike?")}>Lift strike</button>
            {v.appeal === "open" && <button className={`button-quiet ${big}`} disabled={busy} onClick={() => act("Appeal declined", close(v.id, false), "Decline this appeal? It cannot be sent again.")}>Decline appeal</button>}
          </Buttons>
        </article>
      ))}
      <h2 className="font-head font-bold">Pauses without a strike</h2>
      {!pauses.length && <p className="text-muted">Nobody is paused this way.</p>}
      {pauses.map((p) => (
        <article key={p.id} className="panel space-y-3">
          <p className="text-sm">Paused until {when(p.until)}</p>
          <Quote content={p.content} />
          <button className={`button-quiet ${big}`} disabled={busy} onClick={() => act("Unpaused", () => apiSend("POST", `/v1/admin/pauses/${p.id}/lift`), "Let this author post again?")}>Unpause</button>
        </article>
      ))}
    </div>
  );
}
