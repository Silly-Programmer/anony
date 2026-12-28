"use client";

import { useEffect, useState } from "react";

import { ApiError, errorText } from "@/shared/api-client";

export function PostSkeletons({ count = 3 }: { count?: number }) {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} aria-hidden className="card space-y-3 py-5 motion-safe:animate-pulse">
          <div className="h-3 w-32 rounded bg-line" />
          <div className="h-3 w-full rounded bg-line" />
          <div className="h-3 w-2/3 rounded bg-line" />
        </div>
      ))}
    </div>
  );
}

const title = (error: unknown) => (error instanceof ApiError ? error.title : "Something went wrong");

/** Counts down from the server's retry-after value, in whole seconds. */
function useRateCountdown(error: unknown, onRetry?: () => void): { seconds: number; retry: () => void } {
  const isRateLimited = error instanceof ApiError && error.status === 429;
  const initial = isRateLimited ? Math.max(0, Math.ceil(error.retryAfter)) : 0;
  const [seconds, setSeconds] = useState(initial);

  useEffect(() => {
    setSeconds(initial);
  }, [initial]);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setInterval(() => {
      setSeconds((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [seconds > 0]);

  // Re-enable automatically when the timer finishes, as long as the caller wants a retry.
  const retry = onRetry ?? (() => undefined);
  return { seconds, retry };
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const gone = error instanceof ApiError && error.status === 404;
  const rateLimited = error instanceof ApiError && error.status === 429;
  const { seconds, retry } = useRateCountdown(error, onRetry);
  const waiting = rateLimited && seconds > 0;

  // This already explains the problem in the page, so the banner above does not repeat it.
  useEffect(() => void window.dispatchEvent(new CustomEvent("server-problem", { detail: null })), [error]);

  const message = gone
    ? "It may have been deleted or removed."
    : rateLimited
      ? `Too many requests. Please wait and try again.${waiting ? ` Try again in ${seconds} ${seconds === 1 ? "second" : "seconds"}.` : " You can try again now."}`
      : errorText(error);

  return (
    <div role="alert" className="py-12 text-center">
      <p className="font-head text-lg font-bold">{title(error)}</p>
      <p className="mt-1 text-sm text-muted" aria-live="polite">{message}</p>
      {onRetry && !gone && (
        <button
          className="button-quiet mt-4 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={waiting}
          onClick={() => { if (!waiting) retry(); }}
        >
          {waiting ? `Try again in ${seconds}s` : "Try again"}
        </button>
      )}
    </div>
  );
}
