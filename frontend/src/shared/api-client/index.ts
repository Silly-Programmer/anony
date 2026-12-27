/** All API calls go to the same origin under /api. */
export class ApiError extends Error {
  status: number;
  code: string;
  /** Seconds to wait before retrying, when the server sent retry-after (429). */
  retryAfter: number;

  constructor(status: number, code: string, message: string, retryAfter = 0) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

const OPT_IN = "nsfw-ok";
let optedInNow = false;

/** The visitor's 18+ confirmation, remembered in this browser only. */
export function isOptedIn(): boolean {
  try {
    return localStorage.getItem(OPT_IN) === "1";
  } catch {
    return optedInNow;
  }
}

export function setOptedIn(value: boolean): void {
  optedInNow = value;
  try {
    if (value) localStorage.setItem(OPT_IN, "1");
    else localStorage.removeItem(OPT_IN);
  } catch {
    // Storage is blocked: the choice lasts until the page is reloaded.
  }
}

const FRIENDLY: Record<number, string> = {
  413: "That is too large to send.",
  502: "The server is starting up or unreachable. Try again shortly.",
  503: "The server is starting up or unreachable. Try again shortly.",
  504: "The server took too long to answer.",
};

function failure(status: number, body: { error?: { code?: string; message?: string } } | null, retryAfter: number): ApiError {
  const code = body?.error?.code ?? "unknown";
  let message = body?.error?.message ?? FRIENDLY[status] ?? (status >= 500 ? "The server had a problem. Try again." : "Request failed.");

  // The pause notice listens for this.
  if (code === "paused" && typeof window !== "undefined") window.dispatchEvent(new Event("standing"));
  return new ApiError(status, code, message, retryAfter);
}

const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
const networkError = (timedOut: boolean) =>
  offline() ? new ApiError(0, "offline", "You are offline. Check your connection and try again.")
  : timedOut ? new ApiError(0, "timeout", "The server took too long to answer.")
  : new ApiError(0, "unreachable", "The server is not reachable right now.");

// How many requests have been waiting more than a few seconds.
let waiting = 0;
function markSlow(change: number) {
  waiting += change;
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("server-slow", { detail: waiting > 0 }));
}

async function call<T>(path: string, init: RequestInit): Promise<T> {
  const headers = { ...(init.headers as Record<string, string>), ...(isOptedIn() ? { "x-nsfw-ok": "1" } : {}) };
  let response: Response;
  let slow = false;
  const timer = setTimeout(() => {
    slow = true;
    markSlow(1);
  }, 5000);
  try {
    // Long enough for a sleeping server to wake.
    response = await fetch(`/api${path}`, { ...init, headers, signal: AbortSignal.timeout(90_000) });
  } catch (error) {
    throw networkError((error as Error).name === "TimeoutError");
  } finally {
    clearTimeout(timer);
    if (slow) markSlow(-1);
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw failure(response.status, body, Number(response.headers.get("retry-after")));
  if (body === null) throw new ApiError(response.status, "bad_response", "Invalid server response.");
  return body as T;
}

/** Like apiSend for one file, reporting progress from 0 to 1. fetch cannot do that, XMLHttpRequest can. */
export function apiUploadProgress<T>(path: string, file: Blob, onProgress: (done: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `/api${path}`);
    request.timeout = 120_000;
    request.setRequestHeader("x-anon-request", "1");
    request.setRequestHeader("content-type", file.type);
    request.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total);
    request.onerror = () => reject(networkError(false));
    request.ontimeout = () => reject(networkError(true));
    request.onload = () => {
      let body = null;
      try {
        body = JSON.parse(request.responseText);
      } catch {
        // Handled below.
      }
      if (request.status < 300 && body) resolve(body as T);
      else reject(failure(request.status, body, Number(request.getResponseHeader("retry-after"))));
    };
    request.send(file);
  });
}

export function apiGet<T>(path: string): Promise<T> {
  return call<T>(path, { headers: { accept: "application/json" } });
}

/** Writes carry a custom header the API requires as protection against forged cross-site requests. */
export function apiSend<T>(
  method: "POST" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
  // keepalive lets a request finish even if the page is being closed.
  options: { keepalive?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json", "x-anon-request": "1" };
  if (body !== undefined) headers["content-type"] = "application/json";
  return call<T>(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), keepalive: options.keepalive });
}

/** Live message for a 429, e.g. "Too many requests. Please wait and try again. Try again in 4 seconds." */
export function rateLimitMessage(error: unknown, seconds: number): string {
  if (!(error instanceof ApiError)) return errorText(error);
  const base = error.message.replace(/\s*Try again in \d+ (seconds?|minutes?)\.?\s*$/, "").trim();
  if (error.status !== 429 || seconds <= 0) return base;
  const wait = seconds < 90 ? `${seconds} ${seconds === 1 ? "second" : "seconds"}` : `${Math.ceil(seconds / 60)} minutes`;
  return `${base} Try again in ${wait}.`;
}

export const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : "The server is not reachable right now.";
