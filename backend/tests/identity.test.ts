import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
import { buildApp, loadSettings } from "../src/app.ts";
import { ipKey } from "../src/core/client_ip.ts";
import { createPool, migrate } from "../src/core/database.ts";
import { createRateLimiter } from "../src/core/rate_limit.ts";
import { loadSecurity } from "../src/core/security.ts";
import { loadIdentitySecrets } from "../src/features/anonymous_identity/index.ts";
import { createToken } from "../src/features/anonymous_identity/token.ts";

const ORIGIN = "http://localhost:3000";
const PROXY = "p".repeat(32);
const SECRET = "a".repeat(32);
const DOWN = "postgres://nobody:nothing@127.0.0.1:1/none";
const url = process.env.TEST_DATABASE_URL;
const db = { skip: !url && "set TEST_DATABASE_URL" };
const write = { origin: ORIGIN, "x-anon-request": "1" };

const closers: Array<() => Promise<void>> = [];
function start(options: { database?: string; vars?: NodeJS.ProcessEnv; secrets?: NodeJS.ProcessEnv; production?: boolean } = {}) {
  const settings = loadSettings("testing", { APP__LOG__LEVEL: "silent", ...options.vars });
  const pool = createPool(options.database ?? url ?? DOWN, settings.database);
  const security = loadSecurity(settings.security, "testing", { PROXY_SECRET: PROXY });
  const app = buildApp(settings, pool, {
    security: { ...security, require_proxy: options.production ?? false },
    identity: loadIdentitySecrets("testing", { IDENTITY_SECRET: SECRET, ...options.secrets }),
  });
  closers.push(async () => { await app.close(); await pool.end(); });
  return app;
}

type App = ReturnType<typeof start>;
let posted = 0;
// "POST" publishes a post, the ordinary way an identity gets created.
const call = (app: App, method: "GET" | "POST" | "DELETE", headers: Record<string, string> = {}) =>
  method === "POST"
    ? app.inject({ method, url: "/api/v1/posts", headers: { ...write, ...headers }, payload: { body: `identity test ${++posted}` } })
    : app.inject({ method, url: "/api/v1/identity", headers: method === "GET" ? headers : { ...write, ...headers } });
const cookieOf = (response: { headers: Record<string, unknown> }) => String(response.headers["set-cookie"]).split(";")[0]!;

let sql: pg.Client;
before(async () => {
  if (!url) return;
  await migrate(url);
  sql = new pg.Client({ connectionString: url });
  await sql.connect();
});
beforeEach(async () => { if (url) await sql.query("TRUNCATE anonymous_visitors CASCADE"); });
after(async () => {
  for (const close of closers) await close();
  await sql?.end();
});

const count = async (table: string) => Number((await sql.query(`SELECT count(*) AS n FROM ${table}`)).rows[0].n);

test("browsing creates nothing; the first write creates one identity that persists", db, async () => {
  const app = start();
  const browsing = await call(app, "GET");
  assert.equal(browsing.headers["set-cookie"], undefined);
  assert.equal(await count("anonymous_visitors"), 0);

  const created = await call(app, "POST");
  assert.equal(created.statusCode, 201);
  assert.match(String(created.headers["set-cookie"]), /HttpOnly; SameSite=Lax; Max-Age=7776000$/);

  const cookie = cookieOf(created);
  const seen = (await call(app, "GET", { cookie })).json();
  assert.equal(seen.identified, true);
  assert.deepEqual(Object.keys(seen).sort(), ["expires_at", "identified"]);
  await call(app, "POST", { cookie });
  assert.equal(await count("anonymous_visitors"), 1);
  // A restart keeps identities, because nothing about them lives in memory.
  assert.equal((await call(start(), "GET", { cookie })).json().identified, true);
});

test("neither the token nor the address is stored in the clear", db, async () => {
  const app = start();
  const cookie = cookieOf(await call(app, "POST", { "x-proxy-secret": PROXY, "x-client-ip": "203.0.113.9" }));
  const stored = await sql.query("SELECT row_to_json(v)::text || row_to_json(s)::text AS all FROM anonymous_visitors v JOIN ip_signals s ON s.visitor_id = v.id");
  assert.doesNotMatch(stored.rows[0].all, new RegExp(`203\\.0\\.113\\.9|${cookie.split(".")[1]}`));
});

test("forged cookies are rejected without touching the database", async () => {
  const app = start({ database: DOWN });
  const foreign = createToken({ token: "z".repeat(32), ipHash: "z".repeat(32) }).token;
  for (const value of [foreign, "v1.abc.def", "garbage", ""]) {
    const response = await call(app, "GET", { cookie: `visitor=${value}` });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().identified, false);
    assert.match(String(response.headers["set-cookie"]), /Max-Age=0/);
  }
});

test("expired and forgotten tokens stop working", db, async () => {
  const app = start();
  const expired = cookieOf(await call(app, "POST"));
  await sql.query("UPDATE anonymous_visitors SET expires_at = now() - interval '1 second'");
  assert.equal((await call(app, "GET", { cookie: expired })).json().identified, false);

  const forgotten = cookieOf(await call(app, "POST"));
  const response = await call(app, "DELETE", { cookie: forgotten });
  assert.match(String(response.headers["set-cookie"]), /Max-Age=0/);
  // A copy of the old cookie must be dead too.
  assert.equal((await call(app, "GET", { cookie: forgotten })).json().identified, false);
});

test("use renews at most once a day", db, async () => {
  const app = start();
  const cookie = cookieOf(await call(app, "POST"));
  assert.equal((await call(app, "GET", { cookie })).headers["set-cookie"], undefined);
  await sql.query("UPDATE anonymous_visitors SET last_seen_at = now() - interval '2 days', expires_at = now() + interval '1 day'");
  const renewed = await call(app, "GET", { cookie });
  assert.equal(cookieOf(renewed), cookie);
  assert.ok(Date.parse(renewed.json().expires_at) > Date.now() + 89 * 86_400_000);
});

test("the token secret can be rotated", db, async () => {
  const cookie = cookieOf(await call(start(), "POST"));
  const rotated = start({ secrets: { IDENTITY_SECRET: "b".repeat(32), IDENTITY_SECRET_PREVIOUS: SECRET } });
  const response = await call(rotated, "GET", { cookie });
  assert.equal(response.json().identified, true);
  assert.notEqual(cookieOf(response), cookie);
  const onlyNew = start({ secrets: { IDENTITY_SECRET: "b".repeat(32) } });
  assert.equal((await call(onlyNew, "GET", { cookie: cookieOf(response) })).json().identified, true);
  assert.equal((await call(onlyNew, "GET", { cookie })).json().identified, false);
});

test("old data is purged", db, async () => {
  await call(start(), "POST");
  await sql.query("UPDATE ip_signals SET seen_on = current_date - 31");
  await sql.query("UPDATE anonymous_visitors SET expires_at = now() - interval '31 days'");
  await call(start(), "POST"); // a fresh process purges on its first write
  assert.equal(await count("anonymous_visitors"), 1);
  assert.equal(await count("ip_signals"), 1);
});

test("new identities are limited per real address, and clearing cookies does not help", db, async () => {
  const app = start({ vars: { APP__ANONYMOUS_IDENTITY__NEW_IDENTITIES_PER_IP_PER_HOUR: "2" } });
  const from = (ip: string) => call(app, "POST", { "x-proxy-secret": PROXY, "x-client-ip": ip });
  assert.equal((await from("203.0.113.1")).statusCode, 201);
  assert.equal((await from("203.0.113.1")).statusCode, 201);
  const blocked = await from("203.0.113.1");
  assert.equal(blocked.statusCode, 429);
  assert.ok(Number(blocked.headers["retry-after"]) > 0);
  assert.equal((await from("203.0.113.2")).statusCode, 201);
  assert.equal(await count("anonymous_visitors"), 3);
});

test("a made-up client address is ignored without the proxy secret", async () => {
  const app = start({ database: DOWN, vars: { APP__SECURITY__REQUESTS_PER_MINUTE: "2" } });
  const spoof = (ip: string) => call(app, "GET", { "x-client-ip": ip, "x-proxy-secret": "wrong" });
  assert.equal((await spoof("1.1.1.1")).statusCode, 200);
  assert.equal((await spoof("2.2.2.2")).statusCode, 200);
  assert.equal((await spoof("3.3.3.3")).statusCode, 429);
  assert.equal((await app.inject("/api/healthz")).statusCode, 200);
});

test("cross-site writes are refused before anything happens", async () => {
  const app = start({ database: DOWN });
  const bad: Record<string, string>[] = [{}, { origin: ORIGIN }, { "x-anon-request": "1" }, { ...write, origin: "https://evil.example" }];
  for (const headers of bad) {
    for (const method of ["POST", "DELETE"] as const) {
      const response = await app.inject({ method, url: method === "POST" ? "/api/v1/posts" : "/api/v1/identity", headers });
      assert.equal(response.statusCode, 403);
    }
  }
});

test("production refuses requests that skip the proxy", async () => {
  const app = start({ database: DOWN, production: true });
  assert.equal((await call(app, "GET")).statusCode, 403);
  assert.equal((await call(app, "GET", { "x-proxy-secret": PROXY })).statusCode, 200);
  assert.equal((await app.inject("/api/healthz")).statusCode, 200);
});

test("production requires its secrets and an https origin", () => {
  const settings = loadSettings("production", {}).security;
  const https = { ...settings, public_origin: "https://site.example" };
  assert.throws(() => loadSecurity(https, "production", {}), /PROXY_SECRET/);
  assert.throws(() => loadSecurity(settings, "production", { PROXY_SECRET: PROXY }), /public_origin/);
  assert.throws(() => loadSecurity({ ...https, public_origin: "http://site.example" }, "production", { PROXY_SECRET: PROXY }), /https/);
  assert.throws(() => loadIdentitySecrets("production", {}), /IDENTITY_SECRET/);
  assert.throws(() => loadIdentitySecrets("testing", { IDENTITY_SECRET: "short" }), /32/);
});

test("the feature can be switched off", async () => {
  const app = start({ database: DOWN, vars: { APP__ANONYMOUS_IDENTITY__ENABLED: "false" } });
  assert.equal((await call(app, "GET")).statusCode, 404);
});

test("rate limiter resets, stays bounded, and IPv6 is grouped by /64", () => {
  let time = 0;
  const limiter = createRateLimiter({ limit: 1, window_seconds: 60, max_keys: 2, now: () => time });
  assert.equal(limiter.hit("a"), 0);
  assert.equal(limiter.hit("a"), 60);
  assert.equal(limiter.hit("b"), 0);
  assert.ok(limiter.hit("c") > 0);
  time = 60_000;
  assert.equal(limiter.hit("c"), 0);
  assert.equal(limiter.hit("a"), 0);

  assert.equal(ipKey("2001:db8:1:2:aaaa::1"), ipKey("2001:0DB8:0001:0002::ffff"));
  assert.notEqual(ipKey("2001:db8:1:2::1"), ipKey("2001:db8:1:3::1"));
  assert.equal(ipKey("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(ipKey("::ffff:203.0.113.5"), "203.0.113.5");
});
