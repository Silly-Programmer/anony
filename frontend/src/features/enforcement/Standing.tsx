"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiGet, apiSend, errorText } from "@/shared/api-client";
import { notify } from "@/shared/ui/toast";
import { absoluteTime } from "@/shared/ui/time";

interface Strike {
  id: string;
  reason: string;
  created_at: string;
  reversed: boolean;
  appeal: "open" | "accepted" | "rejected" | null;
}

/** Tells a visitor about their strikes and pause, and takes appeals. Silent for everyone else. */
export function Standing() {
  const [data, setData] = useState<{ paused_until: string | null; strikes: Strike[] } | null>(null);
  const [appealing, setAppealing] = useState("");
  const [text, setText] = useState("");

  const load = useCallback(() => void apiGet<NonNullable<typeof data>>("/v1/standing").then(setData, () => {}), []);
  useEffect(() => {
    load();
    window.addEventListener("standing", load);
    return () => window.removeEventListener("standing", load);
  }, [load]);

  const strikes = data?.strikes.filter((s) => !s.reversed) ?? [];
  if (!strikes.length && !data?.paused_until) return null;

  async function send(event: FormEvent) {
    event.preventDefault();
    try {
      await apiSend("POST", "/v1/appeals", { violation_id: appealing, text });
      notify("Appeal sent");
      setAppealing("");
      setText("");
      load();
    } catch (error) {
      notify(errorText(error), "error");
    }
  }

  return (
    <section role="status" className="panel mb-3 border-danger text-sm">
      <p className="font-bold">
        {data!.paused_until ? `Posting is paused until ${new Date(data!.paused_until).toLocaleString()}` : `You have ${strikes.length === 1 ? "a warning" : `${strikes.length} strikes`}`}
      </p>
      <p className="text-muted">{data!.paused_until ? "You can still read." : "More broken rules will pause posting."}</p>
      <ul className="mt-2 space-y-2">
        {strikes.map((strike) => (
          <li key={strike.id}>
            {strike.reason} · <time dateTime={strike.created_at} title={absoluteTime(strike.created_at)}>{new Date(strike.created_at).toLocaleDateString()}</time>{" "}
            {strike.appeal ? <span className="text-muted">Appeal {strike.appeal === "open" ? "waiting" : "declined"}</span>
              : <button className="cursor-pointer underline" onClick={() => setAppealing(strike.id)}>Appeal</button>}
            {appealing === strike.id && (
              <form onSubmit={send} className="mt-2 flex flex-wrap gap-2">
                <textarea required maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} aria-label="Why should this be lifted?" placeholder="Why should this be lifted?" className="w-full rounded-lg border border-line bg-bg p-2 text-base" />
                <button className="button">Send appeal</button>
                <button type="button" className="button-quiet" onClick={() => setAppealing("")}>Cancel</button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
