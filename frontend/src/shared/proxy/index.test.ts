import assert from "node:assert/strict";
import { test } from "node:test";
import { proxy } from "./index.ts";

const env = { API_ORIGIN: "https://api.example", PROXY_SECRET: "s".repeat(32) };

test("forwards with our secret and the real address, ignoring the browser's claims", async () => {
  let seen: Request | undefined;
  const fetcher = (async (url: URL, init: RequestInit) => {
    seen = new Request(url, init);
    return new Response("{}", { headers: { "set-cookie": "a=b" } });
  }) as unknown as typeof fetch;
  const request = new Request("https://site.example/api/v1/identity?x=1", {
    method: "POST",
    headers: { "x-proxy-secret": "forged", "x-client-ip": "1.1.1.1", "cf-connecting-ip": "203.0.113.9" },
  });
  const response = await proxy(request, env, fetcher);
  assert.equal(seen!.url, "https://api.example/api/v1/identity?x=1");
  assert.equal(seen!.headers.get("x-proxy-secret"), env.PROXY_SECRET);
  assert.equal(seen!.headers.get("x-client-ip"), "203.0.113.9");
  assert.equal(response.headers.get("set-cookie"), "a=b");
});

test("reports missing configuration and outages in the API's error shape", async () => {
  const request = new Request("https://site.example/api/readyz");
  assert.equal((await proxy(request, {})).status, 503);
  const down = (async () => { throw new Error("secret detail"); }) as unknown as typeof fetch;
  const response = await proxy(request, env, down);
  assert.equal(response.status, 502);
  assert.doesNotMatch(await response.text(), /secret detail/);
});
