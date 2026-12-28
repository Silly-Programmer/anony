/** All API calls go to the same origin under /api. */
export class ApiError extends Error {
  status: number;
  code: string;
  /** Seconds to wait before retrying, when the server sent retry-after (429). */
  retryAfter: number;
  /** Short heading in everyday words. */
  title = "Something went wrong";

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

// Every message says what happened and what to do next, in everyday words.
type Words = [title: string, message: string];
const WAKING: Words = ["The server is waking up", "It sleeps when nobody is using it and takes about a minute to start. Wait a minute, then try again. Your typed text is kept."];
const NOT_ANSWERING: Words = ["The server is not answering", "It may be restarting, updating or switched off for a while. Try again in a few minutes. If it still fails tomorrow, tell the site owner."];
const SLOW: Words = ["The server took too long", "Check your internet and try again. If you were posting, reload first to see whether it already went through."];
const NO_DATABASE: Words = ["Saved data is unavailable", "The server is running but cannot reach its database. Wait a minute, then try again."];
const NOT_SET_UP: Words = ["The site is not set up correctly", "Only the site owner can fix this. Please come back later."];

function explain(status: number, code: string, fromServer?: string): Words {
  if (fromServer === "The service is not configured.") return NOT_SET_UP;
  // The API itself answered "unavailable": it is awake, but its database is not.
  if (code === "unavailable" && fromServer !== "The server is not reachable right now.") return NO_DATABASE;
  if (status === 504) return SLOW;
  if ([502, 503, 520, 521, 522, 523, 524].includes(status)) return WAKING;
  if (status >= 500) return ["Something broke on our side", `This is not your fault. Try again in a moment. If it keeps happening, tell the site owner (error ${status}).`];
  if (status === 429) return ["Slow down a little", fromServer ?? "Too many requests. Wait a minute, then try again."];
  if (status === 413) return ["That is too large", "Choose a smaller file or shorten your text, then try again."];
  if (status === 404) return ["This isn’t here", fromServer ?? "It may have been deleted or removed."];
  if (code === "forbidden") return ["The request was blocked", "Reload the page and try again. If it still fails, open the site from its usual address."];
  return [status === 403 ? "Not allowed" : "That did not work", fromServer ?? "Reload the page and try again."];
}

function described(status: number, code: string, words: Words, retryAfter = 0): ApiError {
  const error = new ApiError(status, code, words[1], retryAfter);
  error.title = words[0];
  return error;
}

function failure(status: number, body: { error?: { code?: string; message?: string } } | null, retryAfter: number): ApiError {
  const code = body?.error?.code ?? "unknown";
  return described(status, code, explain(status, code, body?.error?.message), retryAfter);
}

const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
const networkError = (timedOut: boolean) =>
  offline() ? described(0, "offline", ["You are offline", "Check your Wi-Fi or mobile data, then try again. Your drafts are kept."])
  : timedOut ? described(0, "timeout", SLOW)
  : described(0, "unreachable", ["Can’t reach the server", "Check your internet, then try again. If other sites work, wait a minute: the server may be starting."]);

/** Tells the banner at the top of the page about a problem, or that it is over (null). */
function report(problem: ApiError | null) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("server-problem", { detail: problem }));
}

// How many requests have been waiting more than a few seconds.
let waiting = 0;
function markSlow(change: number) {
  waiting += change;
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("server-slow", { detail: waiting > 0 }));
}

/** A sleeping server takes about a minute to start, so loading requests keep trying this long. */
const WAKE_MS = 100_000;
const RETRY_EVERY_MS = 5000;

/** What a server that is still starting looks like. A loading page arrives as a success with no JSON. */
const stillStarting = (error: ApiError) =>
  [502, 503, 504].includes(error.status) || error.code === "unreachable" || error.code === "bad_response";

async function attempt<T>(path: string, init: RequestInit, timeout: number): Promise<T> {
  const headers = { ...(init.headers as Record<string, string>), ...(isOptedIn() ? { "x-nsfw-ok": "1" } : {}) };
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { ...init, headers, signal: AbortSignal.timeout(timeout) });
  } catch (error) {
    throw networkError((error as Error).name === "TimeoutError");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw failure(response.status, body, Number(response.headers.get("retry-after")));
  // A page instead of data is what the host shows while the server starts.
  if (body === null) throw described(response.status, "bad_response", WAKING);
  return body as T;
}

async function call<T>(path: string, init: RequestInit): Promise<T> {
  // Only reading is repeated. Repeating a write could post something twice.
  const reading = !init.method;
  const end = Date.now() + WAKE_MS;
  let slow = false;
  const note = () => {
    if (slow) return;
    slow = true;
    markSlow(1);
  };
  const timer = setTimeout(note, 5000);
  try {
    for (;;) {
      try {
        const result = await attempt<T>(path, init, reading ? Math.max(1000, end - Date.now()) : 90_000);
        report(null);
        return result;
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (!reading || !stillStarting(error) || Date.now() + RETRY_EVERY_MS >= end) {
          // Retrying has not helped, so "waking up" is no longer the honest answer.
          if (reading && error.title === WAKING[0]) [error.title, error.message] = NOT_ANSWERING;
          // A 4xx answer means the server is fine; only the request was refused.
          report(error.status >= 500 || error.status === 0 || error.code === "bad_response" ? error : null);
          throw error;
        }
        note();
        await new Promise((resolve) => setTimeout(resolve, RETRY_EVERY_MS));
      }
    }
  } finally {
    clearTimeout(timer);
    if (slow) markSlow(-1);
  }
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

/** Reads that change rarely (config, announcement) are cached for the life of the tab,
 *  or until `ttlMs` passes. The promise is shared, so two components mounting at once
 *  still make one request. Failed reads are not cached. */
const readCache = new Map<string, { at: number; value: Promise<unknown> }>();
export function cachedGet<T>(path: string, ttlMs = 60_000): Promise<T> {
  const found = readCache.get(path);
  if (found && Date.now() - found.at < ttlMs) return found.value as Promise<T>;
  const value = apiGet<T>(path).catch((error) => {
    readCache.delete(path);
    throw error;
  });
  readCache.set(path, { at: Date.now(), value });
  return value;
}

/** Forget a cached read, e.g. after an admin changes the announcement. */
export function forgetCached(path: string): void {
  readCache.delete(path);
}
