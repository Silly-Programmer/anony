"use client";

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

function title(error: unknown) {
  if (!(error instanceof ApiError)) return "Something went wrong";
  if (error.code === "offline") return "You are offline";
  if (error.code === "unreachable" || error.code === "timeout") return "Can’t reach the server";
  if (error.status === 404) return "This isn’t here";
  if (error.status === 429) return "Slow down a little";
  if (error.status === 403) return "Not allowed";
  return "Something went wrong";
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const gone = error instanceof ApiError && error.status === 404;
  return (
    <div role="alert" className="py-12 text-center">
      <p className="font-head text-lg font-bold">{title(error)}</p>
      <p className="mt-1 text-sm text-muted">{gone ? "It may have been deleted or removed." : errorText(error)}</p>
      {onRetry && !gone && <button className="button-quiet mt-4" onClick={onRetry}>Try again</button>}
    </div>
  );
}
