import { useEffect, useState } from "react";

export function timeAgo(iso: string, now: number = Date.now()): string {
  const seconds = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
}

/** Absolute local timestamp, for the tooltip on <time>. */
export function absoluteTime(iso: string): string {
  return new Date(iso).toLocaleString();
}

/**
 * A "now" that advances once a minute, so relative labels (just now / 3 min ago)
 * do not freeze while the tab stays open. Mount once near the root, or use it in
 * the component that renders the timestamps.
 */
export function useNow(intervalMs: number = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    // Re-sync immediately when the tab becomes visible, since timers are throttled in background tabs.
    const wake = () => setNow(Date.now());
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
    };
  }, [intervalMs]);
  return now;
}
