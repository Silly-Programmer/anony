"use client";

import { useCallback, useEffect, useState } from "react";
import { apiGet } from "@/shared/api-client";

type State = "checking" | "ready" | "unavailable";

const labels: Record<State, string> = {
  checking: "Connecting… the first visit can take a minute.",
  ready: "The server and database are ready.",
  unavailable: "The server is not reachable right now.",
};

export function StatusCard() {
  const [state, setState] = useState<State>("checking");

  const check = useCallback(() => {
    setState("checking");
    apiGet("/readyz").then(
      () => setState("ready"),
      () => setState("unavailable"),
    );
  }, []);

  useEffect(check, [check]);

  return (
    <section className="rounded-2xl border border-black/10 p-5 dark:border-white/15">
      <p role="status">{labels[state]}</p>
      {state === "unavailable" && (
        <button onClick={check} className="mt-3 rounded-full border px-4 py-1.5 text-sm">
          Try again
        </button>
      )}
    </section>
  );
}
