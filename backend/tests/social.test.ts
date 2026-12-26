import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
import { buildApp, loadSettings } from "../src/app.ts";
import { createPool, migrate } from "../src/core/database.ts";
import { loadSecurity } from "../src/core/security.ts";
import { loadIdentitySecrets } from "../src/features/anonymous_identity/index.ts";

const url = process.env.TEST_DATABASE_URL;
const db = { skip: !url && "set TEST_DATABASE_URL" };
const ADMIN = "t".repeat(32);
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
  await sql.query("TRUNCATE anonymous_visitors, posts, reports CASCADE");
  await app?.close();
  await pool?.end();
  const settings = loadSettings("testing", { APP__LOG__LEVEL: "silent", APP__POSTS__PAGE_SIZE: "2", APP__COMMENTS__MAX_DEPTH: "1" });
  pool = createPool(url, settings.database);
  app = buildApp(settings, pool, {
    security: loadSecurity(settings.security, "testing", {}),
    identity: loadIdentitySecrets("testing", {}),
    adminToken: ADMIN,
  });
});
after(async () => {
  await app?.close();
  await pool?.end();
  await sql?.end();
});

/** One browser: keeps its cookie between requests. */
function visitor() {
  let cookie = "";
  return async (method: "GET" | "POST" | "PUT" | "DELETE", path: string, payload?: object, extra: Record<string, string> = {}) => {
    const response = await app.inject({
      method,
      url: `/api/v1${path}`,
      payload,
      headers: { origin: "http://localhost:3000", "x-anon-request": "1", cookie, ...extra },
    });
    const set = response.headers["set-cookie"];
    if (set) cookie = String(set).split(";")[0]!;
    return { status: response.statusCode, body: response.json() };
  };
}
const publish = async (user: ReturnType<typeof visitor>, body: string) => (await user("POST", "/posts", { body })).body.id as string;

test("post, read, and never expose the author", db, async () => {
  const alice = visitor();
  const id = await publish(alice, "  hello  ");
  const feed = await visitor()("GET", "/posts");
  assert.equal(feed.body.posts[0].body, "hello");
  assert.equal(feed.body.posts[0].mine, false);
  assert.doesNotMatch(JSON.stringify(feed.body), /author/);
  assert.equal((await alice("GET", `/posts/${id}`)).body.post.mine, true);
});

test("bad and repeated posts are refused", db, async () => {
  const alice = visitor();
  for (const body of ["", "   ", "x".repeat(5001), "a\u0000b"]) {
    assert.equal((await alice("POST", "/posts", { body })).status, 400);
  }
  assert.equal((await sql.query("SELECT 1 FROM anonymous_visitors")).rowCount, 0);
  await publish(alice, "same");
  assert.equal((await alice("POST", "/posts", { body: "same" })).status, 409);
});

test("pages neither skip nor repeat", db, async () => {
  await sql.query("INSERT INTO posts (body, created_at) SELECT 'p' || n, '2026-01-01' FROM generate_series(1, 5) n");
  const reader = visitor();
  const seen: string[] = [];
  let cursor = "";
  do {
    const page = (await reader("GET", `/posts${cursor && `?cursor=${cursor}`}`)).body;
    seen.push(...page.posts.map((p: { body: string }) => p.body));
    cursor = page.next_cursor;
  } while (cursor);
  assert.deepEqual([...seen].sort(), ["p1", "p2", "p3", "p4", "p5"]);
  assert.equal((await reader("GET", "/posts?cursor=junk")).status, 400);
});

test("NSFW, pending, held, removed and deleted posts are unreachable", db, async () => {
  const hidden = await sql.query(`INSERT INTO posts (body, rating, status, deleted_at) VALUES
    ('a','nsfw','published',NULL), ('b','general','pending',NULL), ('c','general','held',NULL),
    ('d','general','removed',NULL), ('e','general','published',now()) RETURNING id`);
  const user = visitor();
  for (const sort of ["latest", "popular"]) assert.deepEqual((await user("GET", `/posts?sort=${sort}`)).body.posts, []);
  for (const { id } of hidden.rows) {
    assert.equal((await user("GET", `/posts/${id}`)).status, 404);
    assert.equal((await user("PUT", `/posts/${id}/like`)).status, 404);
    assert.equal((await user("POST", `/posts/${id}/comments`, { body: "hi" })).status, 404);
  }
  assert.equal((await sql.query("SELECT 1 FROM post_likes")).rowCount, 0);
});

test("likes count once and can be undone", db, async () => {
  const [alice, bob] = [visitor(), visitor()];
  const id = await publish(alice, "like me");
  await bob("PUT", `/posts/${id}/like`);
  await bob("PUT", `/posts/${id}/like`);
  let post = (await bob("GET", `/posts/${id}`)).body.post;
  assert.deepEqual([post.like_count, post.liked], [1, true]);
  await bob("DELETE", `/posts/${id}/like`);
  await bob("DELETE", `/posts/${id}/like`);
  post = (await bob("GET", `/posts/${id}`)).body.post;
  assert.deepEqual([post.like_count, post.liked], [0, false]);
  assert.equal((await bob("PUT", "/posts/00000000-0000-4000-8000-000000000000/like")).status, 404);
});

test("replies nest to the limit and keep their place when deleted", db, async () => {
  const [alice, bob] = [visitor(), visitor()];
  const id = await publish(alice, "thread");
  const first = (await bob("POST", `/posts/${id}/comments`, { body: "one" })).body;
  const second = (await alice("POST", `/posts/${id}/comments`, { body: "two", parent_id: first.id })).body;
  assert.equal(second.depth, 1);
  assert.equal((await bob("POST", `/posts/${id}/comments`, { body: "three", parent_id: second.id })).status, 400);
  assert.equal((await alice("DELETE", `/comments/${first.id}`)).status, 404);
  assert.equal((await bob("DELETE", `/comments/${first.id}`)).status, 200);
  const view = (await alice("GET", `/posts/${id}`)).body;
  assert.equal(view.post.reply_count, 1);
  assert.deepEqual(view.comments.map((c: { body: string | null }) => c.body), [null, "two"]);
});

test("only the author can delete a post", db, async () => {
  const alice = visitor();
  const id = await publish(alice, "mine");
  assert.equal((await visitor()("DELETE", `/posts/${id}`)).status, 404);
  assert.equal((await alice("DELETE", `/posts/${id}`)).status, 200);
  assert.equal((await alice("GET", `/posts/${id}`)).status, 404);
});

test("reports reach the admin, urgent first, and removal hides the post", db, async () => {
  const [alice, bob, admin] = [visitor(), visitor(), visitor()];
  const ordinary = await publish(alice, "spammy");
  const serious = await publish(alice, "serious");
  await bob("POST", "/reports", { target_type: "post", target_id: ordinary, category: "spam" });
  await bob("POST", "/reports", { target_type: "post", target_id: serious, category: "child_safety" });
  assert.equal((await admin("GET", "/admin/reports")).status, 404);
  const auth = { authorization: `Bearer ${ADMIN}` };
  const queue = (await admin("GET", "/admin/reports", undefined, auth)).body.reports;
  assert.equal(queue[0].target_id, serious);
  assert.equal(queue[0].content.body, "serious");
  await admin("POST", "/admin/decisions", { target_type: "post", target_id: serious, action: "remove" }, auth);
  assert.equal((await bob("GET", `/posts/${serious}`)).status, 404);
  assert.equal((await admin("GET", "/admin/reports", undefined, auth)).body.reports.length, 1);
});
