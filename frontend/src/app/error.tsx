"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="py-16 text-center">
      <p className="font-head text-lg font-bold">This page hit a problem</p>
      <p className="mt-1 text-sm text-muted">Your drafts are safe.</p>
      <button className="button mt-4" onClick={reset}>Try again</button>
    </div>
  );
}
