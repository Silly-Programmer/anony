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
    <section className="rounded-(--radius) border border-line bg-surface p-4">
      <p role="status">{labels[state]}</p>
      {state === "unavailable" && (
        <button onClick={check} className="button-quiet mt-3">
          Try again
        </button>
      )}
    </section>
  );
}
