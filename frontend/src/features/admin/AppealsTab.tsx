"use client";

import { useEffect, useState } from "react";
import { apiGet, apiSend } from "@/shared/api-client";
import { Badge, big, Buttons, card, Empty, Quote, when, type Content, type TabProps } from "./shared";

interface Violation {
  id: string;
  reason: string;
  created_at: string;
  paused_until: string | null;
  appeal: string | null;
  appeal_text: string | null;
  content: Content | null;
}

export function AppealsTab({ act, busy, tick, fail }: TabProps) {
  const [violations, setViolations] = useState<Violation[] | null>(null);

  useEffect(() => {
    void apiGet<{ violations: Violation[] }>("/v1/admin/violations").then((d) => setViolations(d.violations), fail);
  }, [tick, fail]);

  if (!violations) return <Empty loading>Loading…</Empty>;
  if (!violations.length) return <Empty>No active strikes or appeals.</Empty>;
  const close = (id: string, accept: boolean) => () => apiSend("POST", `/v1/admin/violations/${id}`, { accept });

  return (
    <div className="space-y-3">
      {violations.map((v) => (
        <article key={v.id} className={`${card} space-y-3 ${v.appeal === "open" ? "!border-accent" : ""}`}>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={v.appeal === "open" ? "danger" : "plain"}>{v.appeal ? `Appeal ${v.appeal}` : "Strike"}</Badge>
            {v.reason}
            <span className="ml-auto font-mono text-xs text-muted">{when(v.created_at)}</span>
          </p>
          {v.appeal_text && <p className="whitespace-pre-wrap rounded-md bg-surface p-3 break-words">{v.appeal_text}</p>}
          <Quote content={v.content} />
          <Buttons>
            <button className={`button-quiet ${big}`} disabled={busy} onClick={() => act("Strike lifted", close(v.id, true), "Lift this strike?")}>Lift strike</button>
            {v.appeal === "open" && <button className={`button-quiet ${big}`} disabled={busy} onClick={() => act("Appeal declined", close(v.id, false), "Decline this appeal? It cannot be sent again.")}>Decline appeal</button>}
          </Buttons>
        </article>
      ))}
    </div>
  );
}
