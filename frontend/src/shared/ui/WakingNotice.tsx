"use client";

import { useEffect, useState } from "react";
import type { ApiError } from "@/shared/api-client";

/** One banner for server trouble: waking up, or what went wrong and what to do. */
export function WakingNotice() {
  const [slow, setSlow] = useState(false);
  const [problem, setProblem] = useState<ApiError | null>(null);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const onSlow = (event: Event) => setSlow((event as CustomEvent<boolean>).detail);
    const onProblem = (event: Event) => setProblem((event as CustomEvent<ApiError | null>).detail);
    window.addEventListener("server-slow", onSlow);
    window.addEventListener("server-problem", onProblem);
    return () => {
      window.removeEventListener("server-slow", onSlow);
      window.removeEventListener("server-problem", onProblem);
    };
  }, []);

  useEffect(() => {
    if (!slow) return;
    // The notice appears after 5 seconds of waiting.
    setSeconds(5);
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [slow]);

  if (slow) {
    return (
      <div role="status" className="panel mb-3 text-sm">
        <p className="font-bold">Waking the server…</p>
        <p>This can take about a minute. Keep this page open; it will load by itself.</p>
        <p aria-hidden className="text-muted">Waiting {seconds} seconds</p>
      </div>
    );
  }
  if (!problem) return null;
  return (
    <div role="alert" className="panel mb-3 text-sm">
      <p className="font-bold">{problem.title}</p>
      <p>{problem.message}</p>
      <button className="button-quiet mt-2" onClick={() => window.location.reload()}>Reload page</button>
    </div>
  );
}
