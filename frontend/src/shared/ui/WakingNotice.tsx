"use client";

import { useEffect, useState } from "react";

/** A free server sleeps when unused. Says so instead of leaving the page looking stuck. */
export function WakingNotice() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const change = (event: Event) => setSlow((event as CustomEvent<boolean>).detail);
    window.addEventListener("server-slow", change);
    return () => window.removeEventListener("server-slow", change);
  }, []);
  if (!slow) return null;
  return <p role="status" className="panel mb-3 text-sm">Waking the server. The first visit can take about a minute.</p>;
}
