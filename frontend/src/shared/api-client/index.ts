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

async function call<T>(path: string, init: RequestInit, fetcher: typeof fetch): Promise<T> {
  const response = await fetcher(`/api${path}`, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = body?.error;
    throw new ApiError(response.status, error?.code ?? "unknown", error?.message ?? "Request failed.");
  }
  if (body === null) throw new ApiError(response.status, "bad_response", "Invalid server response.");
  return body as T;
}

export function apiGet<T>(path: string, fetcher: typeof fetch = fetch): Promise<T> {
  return call<T>(path, { headers: { accept: "application/json" } }, fetcher);
}

/** Writes carry a custom header the API requires as protection against forged cross-site requests. */
export function apiSend<T>(method: "POST" | "DELETE", path: string, fetcher: typeof fetch = fetch): Promise<T> {
  return call<T>(path, { method, headers: { accept: "application/json", "x-anon-request": "1" } }, fetcher);
}
