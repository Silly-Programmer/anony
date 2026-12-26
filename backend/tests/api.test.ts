import assert from "node:assert/strict";
import { test } from "node:test";
import { buildApp, loadSettings } from "../src/app.ts";
import { createPool, migrate } from "../src/core/database.ts";
import { loadSecurity } from "../src/core/security.ts";
import { loadIdentitySecrets } from "../src/features/anonymous_identity/index.ts";

/** Nothing listens on port 1, so this simulates a database outage. */
const DOWN = "postgres://nobody:nothing@127.0.0.1:1/none";

async function send(url: string, method: "GET" | "POST", path: string, body?: string) {
  const settings = loadSettings("testing", { APP__LOG__LEVEL: "silent", APP__SERVER__MAX_BODY_BYTES: "16" });
  const pool = createPool(url, settings.database);
  const app = buildApp(settings, pool, {
    security: loadSecurity(settings.security, "testing", {}),
    identity: loadIdentitySecrets("testing", {}),
  });
  const headers = body ? { "content-type": "text/plain" } : {};
  const response = await app.inject({ method, url: path, headers, payload: body });
  await app.close();
  await pool.end();
  return response;
}

test("liveness works without a database", async () => {
  const response = await send(DOWN, "GET", "/api/healthz");
  assert.equal(response.statusCode, 200);
  assert.ok(response.headers["x-request-id"]);
});

test("readiness reports an outage without leaking details", async () => {
  const response = await send(DOWN, "GET", "/api/readyz");
  assert.equal(response.statusCode, 503);
  assert.equal(response.json().error.code, "unavailable");
  assert.doesNotMatch(response.body, /nobody|127\.0\.0\.1/);
});

test("errors have one shape", async () => {
  const missing = await send(DOWN, "GET", "/api/missing");
  assert.equal(missing.json().error.code, "not_found");
  const large = await send(DOWN, "POST", "/api/healthz", "x".repeat(100));
  assert.ok([404, 413].includes(large.statusCode));
});

const url = process.env.TEST_DATABASE_URL;
test("migrations apply twice and readiness passes", { skip: !url && "set TEST_DATABASE_URL" }, async () => {
  await migrate(url!);
  await migrate(url!);
  assert.equal((await send(url!, "GET", "/api/readyz")).statusCode, 200);
});
