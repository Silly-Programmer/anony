/** All API calls go to the same origin under /api. */
export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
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

async function call<T>(path: string, init: RequestInit, fetcher: typeof fetch): Promise<T> {
  const headers = { ...(init.headers as Record<string, string>), ...(isOptedIn() ? { "x-nsfw-ok": "1" } : {}) };
  const response = await fetcher(`/api${path}`, { ...init, headers });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = body?.error;
    throw new ApiError(response.status, error?.code ?? "unknown", error?.message ?? "Request failed.");
  }
  if (body === null) throw new ApiError(response.status, "bad_response", "Invalid server response.");
  return body as T;
}

export function apiGet<T>(path: string, fetcher: typeof fetch = fetch, extra: Record<string, string> = {}): Promise<T> {
  return call<T>(path, { headers: { accept: "application/json", ...extra } }, fetcher);
}

/** Writes carry a custom header the API requires as protection against forged cross-site requests. */
export function apiSend<T>(
  method: "POST" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
  fetcher: typeof fetch = fetch,
  extra: Record<string, string> = {},
): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json", "x-anon-request": "1", ...extra };
  if (body !== undefined) headers["content-type"] = "application/json";
  return call<T>(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, fetcher);
}

/** Sends one image as the raw request body. */
export function apiUpload<T>(path: string, file: Blob, fetcher: typeof fetch = fetch): Promise<T> {
  const headers = { accept: "application/json", "x-anon-request": "1", "content-type": file.type };
  return call<T>(path, { method: "POST", headers, body: file }, fetcher);
}

export const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : "The server is not reachable right now.";
