/**
 * Forwards /api/* to the API so the browser sees one origin (ARCHITECTURE.md, section 2).
 * Runs on Cloudflare, not in the browser. Keeps the visitor cookie first-party.
 */
export interface ProxyEnv {
  API_ORIGIN?: string;
  PROXY_SECRET?: string;
}

const failure = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status, headers: { "cache-control": "no-store" } });

export async function proxy(request: Request, env: ProxyEnv, fetcher: typeof fetch = fetch): Promise<Response> {
  if (!env.API_ORIGIN || !env.PROXY_SECRET) return failure(503, "unavailable", "The service is not configured.");

  const incoming = new URL(request.url);
  const target = new URL(env.API_ORIGIN);
  target.pathname = incoming.pathname;
  target.search = incoming.search;

  const headers = new Headers(request.headers);
  headers.delete("host");
  // Always overwrite: a browser must not be able to choose these.
  headers.set("x-proxy-secret", env.PROXY_SECRET);
  headers.delete("x-client-ip");
  const address = request.headers.get("cf-connecting-ip");
  if (address) headers.set("x-client-ip", address);

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  try {
    const response = await fetcher(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      // Following a redirect could send the secret somewhere else.
      redirect: "manual",
    });
    return new Response(response.body, response);
  } catch {
    return failure(502, "unavailable", "The server is not reachable right now.");
  }
}
