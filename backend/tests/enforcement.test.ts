import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
import { buildApp, loadSettings } from "../src/app.ts";
import { createPool, migrate } from "../src/core/database.ts";
import { loadSecurity } from "../src/core/security.ts";
import { codeAt, createAdmin, stepAt } from "../src/features/admin_auth/index.ts";
import { loadIdentitySecrets } from "../src/features/anonymous_identity/index.ts";
import { pauseHours } from "../src/features/enforcement/index.ts";
import { adminCookie, decode, PASSWORD } from "./admin.ts";

const url = process.env.TEST_DATABASE_URL;
const db = { skip: !url && "set TEST_DATABASE_URL" };
let sql: pg.Client;
let pool: pg.Pool;
let app: ReturnType<typeof buildApp>;

before(async () => {
  if (!url) return;
  await migrate(url);
  sql = new pg.Client({ connectionString: url });
  await sql.connect();
});
beforeEach(async () => {
  if (!url) return;
  await sql.query("TRUNCATE anonymous_visitors, posts, reports, admins, audit_log CASCADE");
  await app?.close();
  await pool?.end();
  const settings = loadSettings("testing", { APP__LOG__LEVEL: "silent" });
  pool = createPool(url, settings.database);
  app = buildApp(settings, pool, { security: loadSecurity(settings.security, "testing", {}), identity: loadIdentitySecrets("testing", {}) });
});
after(async () => {
  await app?.close();
  await pool?.end();
  await sql?.end();
});

function visitor(cookie = "") {
  return async (method: "GET" | "POST" | "DELETE", path: string, payload?: object) => {
    const response = await app.inject({
      method, url: `/api/v1${path}`, payload,
      headers: { origin: "http://localhost:3000", "x-anon-request": "1", cookie },
    });
    const set = response.headers["set-cookie"];
    if (set) cookie = String(set).split(";")[0]!;
    return { status: response.statusCode, body: response.json() };
  };
}

test("the pause grows with each strike and the last step repeats", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 9].map((n) => pauseHours(n, [0, 0, 24, 168, 720])), [0, 0, 24, 168, 720, 720]);
});

test("three confirmed strikes pause publishing; an accepted appeal restores", db, async () => {
  const user = visitor();
  const admin = visitor(await adminCookie(app, pool));
  const ids: string[] = [];
  for (const body of ["one", "two", "three"]) ids.push((await user("POST", "/posts", { body })).body.id);
  for (const id of ids) {
    assert.equal((await admin("POST", "/admin/decisions", { target_type: "post", target_id: id, action: "strike" })).status, 200);
  }
  const standing = (await user("GET", "/standing")).body;
  assert.equal(standing.strikes.length, 3);
  assert.ok(standing.paused_until);
  const blocked = await user("POST", "/posts", { body: "four" });
  assert.deepEqual([blocked.status, blocked.body.error.code], [403, "paused"]);
  // Preserved, not erased.
  assert.equal((await sql.query("SELECT 1 FROM posts WHERE preserve_until > now() + interval '179 days'")).rowCount, 3);

  const latest = standing.strikes[0];
  assert.equal((await visitor()("POST", "/appeals", { violation_id: latest.id, text: "not mine" })).status, 404);
  assert.equal((await user("POST", "/appeals", { violation_id: latest.id, text: "It was fine" })).status, 200);
  assert.equal((await user("POST", "/appeals", { violation_id: latest.id, text: "again" })).status, 404);
  assert.equal((await admin("POST", `/admin/violations/${latest.id}`, { accept: true })).status, 200);
  assert.equal((await user("GET", "/standing")).body.paused_until, null);
  assert.equal((await user("GET", `/posts/${ids[2]}`)).status, 200);
  const audit = (await admin("GET", "/admin/audit")).body.entries;
  assert.ok(audit.length >= 5);
});

test("removing without a strike does not punish", db, async () => {
  const user = visitor();
  const admin = visitor(await adminCookie(app, pool));
  const id = (await user("POST", "/posts", { body: "hello" })).body.id;
  await admin("POST", "/admin/decisions", { target_type: "post", target_id: id, action: "remove" });
  assert.deepEqual((await user("GET", "/standing")).body.strikes, []);
});

test("sign-in needs the password and an unused code", db, async () => {
  const { secret } = await createAdmin(pool, "boss", PASSWORD);
  const code = codeAt(decode(secret), stepAt());
  const login = (password: string, value: string) => visitor()("POST", "/admin/session", { username: "boss", password, code: value });
  assert.equal((await login("wrong password!", code)).status, 401);
  assert.equal((await login(PASSWORD, "abcdef")).status, 401);
  assert.equal((await login(PASSWORD, code)).status, 200);
  assert.equal((await login(PASSWORD, code)).status, 401);
  assert.equal((await visitor()("GET", "/admin/violations")).status, 404);
  assert.equal((await visitor("admin=forged")("GET", "/admin/audit")).status, 404);
});
