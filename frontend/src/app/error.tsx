"use client";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const slow = /timeout|too long/i.test(error?.message ?? "");
  return (
    <div role="alert" className="py-16 text-center">
      <p className="font-head text-lg font-bold">
        {offline ? "You are offline" : slow ? "This is taking too long" : "This page hit a problem"}
      </p>
      <p className="mt-1 text-sm text-muted">
        {offline
          ? "Reconnect and try again. Your drafts are safe."
          : slow
            ? "The server is slow to answer. Try again in a moment."
            : "Your drafts are safe."}
      </p>
      <button className="button mt-4" onClick={reset}>Try again</button>
    </div>
  );
}
