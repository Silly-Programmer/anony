import { adminCookie } from "./admin.ts";
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
import sharp from "sharp";
import { buildApp, loadSettings } from "../src/app.ts";
import { createPool, migrate } from "../src/core/database.ts";
import { loadSecurity } from "../src/core/security.ts";
import type { ObjectStorage } from "../src/core/storage.ts";
import { loadIdentitySecrets } from "../src/features/anonymous_identity/index.ts";
import { decide, postStatusFor, verdictFor } from "../src/features/moderation/index.ts";

const rules = { adult_above: 0.5, block_above: 0.6, nsfw_images_need_review: false };
const SAFE = { explicit: 0.01, adult: 0.05 };
const SUGGESTIVE = { explicit: 0.1, adult: 0.9 };
const EXPLICIT = { explicit: 0.95, adult: 0.99 };

test("policy: safe stays, suggestive moves to 18+, explicit is blocked", () => {
  assert.deepEqual([SAFE, SUGGESTIVE, EXPLICIT].map((s) => verdictFor(s, rules)), ["safe", "adult", "blocked"]);
  assert.deepEqual(decide("safe", "general", rules, true), { status: "approved", rating: "general" });
  assert.deepEqual(decide("adult", "general", rules, true), { status: "approved", rating: "nsfw" });
  assert.deepEqual(decide("safe", "nsfw", rules, true), { status: "approved", rating: "nsfw" });
  assert.equal(decide("adult", "general", rules, false).status, "rejected");
  assert.equal(decide("blocked", "nsfw", rules, true).status, "rejected");
  assert.equal(decide("adult", "nsfw", { ...rules, nsfw_images_need_review: true }, true).status, "held");
  assert.equal(postStatusFor(["approved", "approved"]), "published");
  assert.equal(postStatusFor(["approved", "quarantined"]), "pending");
  assert.equal(postStatusFor(["held", "quarantined"]), "held");
  assert.equal(postStatusFor(["approved", "held", "rejected"]), "removed");
});

const url = process.env.TEST_DATABASE_URL;
const db = { skip: !url && "set TEST_DATABASE_URL" };
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const stored = new Set<string>();
/** A fake model: each test sets the scores, or null to make it fail. */
let next: typeof SAFE | null = SAFE;
const classifier = {
  name: "fake",
  score: async () => {
    if (!next) throw new Error("model failed");
    return next;
  },
};
const storage: ObjectStorage = {
  signedUrl: (method, key) => `https://storage.test/${key}?m=${method}`,
  put: async (key) => void stored.add(key),
  delete: async (key) => void stored.delete(key),
};
let sql: pg.Client;
let pool: pg.Pool;
let app: ReturnType<typeof buildApp>;

const realFetch = globalThis.fetch;
let original: Buffer;
before(async () => {
  if (!url) return;
  original = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#f00" } }).jpeg().toBuffer();
  globalThis.fetch = async () => new Response(new Uint8Array(original));
  await migrate(url);
  sql = new pg.Client({ connectionString: url });
  await sql.connect();
});
beforeEach(async () => {
  if (!url) return;
  stored.clear();
  await sql.query("TRUNCATE anonymous_visitors, posts, reports, media CASCADE");
  await app?.close();
  await pool?.end();
  const settings = loadSettings("testing", {
    APP__LOG__LEVEL: "silent", APP__UPLOADS__ENABLED: "true", APP__FEEDS__NSFW_FEED_ENABLED: "true",
    APP__MODERATION__RETRY_DELAY_SECONDS: "0",
  });
  pool = createPool(url, settings.database);
  app = buildApp(settings, pool, {
    security: loadSecurity(settings.security, "testing", {}),
    identity: loadIdentitySecrets("testing", {}),
    uploads: { storage },
  }, classifier);
});
after(async () => {
  globalThis.fetch = realFetch;
  await app?.close();
  await pool?.end();
  await sql?.end();
});

function visitor(extra: Record<string, string> = {}) {
  let cookie = "";
  return async (method: "GET" | "POST" | "PUT" | "DELETE", path: string, payload?: object | Buffer, more: Record<string, string> = {}) => {
    const response = await app.inject({
      method,
      url: `/api/v1${path}`,
      payload,
      headers: {
        origin: "http://localhost:3000", "x-anon-request": "1", cookie, ...extra,
        ...(Buffer.isBuffer(payload) ? { "content-type": "image/jpeg" } : {}), ...more,
      },
    });
    const set = response.headers["set-cookie"];
    if (set) cookie = String(set).split(";")[0]!;
    return { status: response.statusCode, body: response.json() };
  };
}
type User = ReturnType<typeof visitor>;
const admin = async () => visitor({ cookie: await adminCookie(app, pool) });
const upload = async (user: User) => (await user("POST", "/uploads", JPEG)).body.id as string;
/** Runs one queued job through the real engine. */
const moderate = async (scores: typeof SAFE | null) => {
  next = scores;
  return app.engine!.processNext();
};
const feed = async (user: User, query = "") => (await user("GET", `/posts${query}`)).body.posts;

test("an image post is invisible to others until the image passes", db, async () => {
  const [alice, bob] = [visitor(), visitor()];
  const image = await upload(alice);
  const created = await alice("POST", "/posts", { body: "", media_ids: [image] });
  assert.equal(created.status, 201);
  assert.equal(created.body.status, "pending");
  assert.deepEqual(await feed(bob), []);
  assert.equal((await bob("GET", `/posts/${created.body.id}`)).status, 404);
  assert.equal((await feed(alice))[0].status, "pending");

  assert.equal(await moderate(SAFE), true);
  const [post] = await feed(bob);
  assert.equal(post.status, "published");
  assert.match(post.images[0].url, /processed\//);
  assert.ok(!stored.has(`quarantine/${image}`), "the original is deleted");
  assert.equal(await moderate(EXPLICIT), false, "a finished job is not run again");
});

test("explicit is blocked and suggestive moves to the 18+ section, with no queue", db, async () => {
  const [alice, bob] = [visitor(), visitor()];
  const adult = visitor({ "x-nsfw-ok": "1" });
  await alice("POST", "/posts", { body: "one", media_ids: [await upload(alice)] });
  await moderate(EXPLICIT);
  assert.equal(stored.size, 0, "a rejected image leaves no files behind");
  assert.deepEqual(await feed(bob), []);
  assert.equal((await feed(alice))[0].status, "removed");

  const moved = (await alice("POST", "/posts", { body: "two", media_ids: [await upload(alice)] })).body.id;
  await moderate(SUGGESTIVE);
  assert.deepEqual(await feed(bob), []);
  assert.equal((await bob("GET", `/posts/${moved}`)).status, 404);
  assert.equal((await feed(adult, "?rating=nsfw"))[0].id, moved);
  const own = (await alice("GET", `/posts/${moved}`)).body.post;
  assert.deepEqual([own.nsfw, own.status], [true, "published"]);
  assert.equal((await (await admin())("GET", "/admin/media")).body.media.length, 0);
});

test("a failing image is retried, then held, never published", db, async () => {
  const alice = visitor();
  await alice("POST", "/posts", { body: "x", media_ids: [await upload(alice)] });
  for (let attempt = 1; attempt <= 3; attempt++) assert.equal(await moderate(null), true);
  assert.equal(await moderate(null), false);
  assert.equal((await feed(alice))[0].status, "held");
  const [waiting] = (await (await admin())("GET", "/admin/media")).body.media;
  assert.equal(waiting.viewable, false);
  assert.equal((await (await admin())("POST", `/admin/media/${waiting.id}`, { action: "approve" })).status, 409);
  // Stand-ins for checked copies, so there is something for the rejection to delete.
  stored.add(`processed/${waiting.id}.webp`).add(`thumbs/${waiting.id}.webp`);
  assert.equal((await (await admin())("POST", `/admin/media/${waiting.id}`, { action: "reject" })).status, 200);
  // Kept, restricted, for the preservation period.
  assert.equal(stored.size, 2);
  await expirePreservation();
  assert.equal(stored.size, 0);
});

test("uploads are checked and cannot be borrowed or reused", db, async () => {
  const [alice, bob] = [visitor(), visitor()];
  assert.equal((await alice("POST", "/uploads", Buffer.from("not an image"))).status, 400);
  const image = await upload(alice);
  assert.equal((await bob("POST", "/posts", { body: "mine now", media_ids: [image] })).status, 400);
  assert.equal((await alice("POST", "/posts", { body: "ok", media_ids: [image] })).status, 201);
  assert.equal((await alice("POST", "/posts", { body: "again", media_ids: [image] })).status, 400);
  assert.equal((await sql.query("SELECT 1 FROM posts")).rowCount, 1);
  assert.equal((await visitor()("POST", "/worker/claim", {})).status, 404, "the old worker API is gone");
});

test("sensitive posts need the opt-in everywhere and never reach the general feed", db, async () => {
  const adult = visitor({ "x-nsfw-ok": "1" });
  const child = visitor();
  const id = (await adult("POST", "/posts", { body: "grown up", rating: "nsfw" })).body.id;
  assert.deepEqual(await feed(child), []);
  assert.deepEqual(await feed(adult), []);
  assert.equal((await child("GET", "/posts?rating=nsfw")).status, 403);
  assert.equal((await feed(adult, "?rating=nsfw"))[0].id, id);
  assert.equal((await child("GET", `/posts/${id}`)).status, 404);
  assert.equal((await child("PUT", `/posts/${id}/like`)).status, 404);
  assert.equal((await child("POST", `/posts/${id}/comments`, { body: "hi" })).status, 404);
  assert.equal((await adult("PUT", `/posts/${id}/like`)).status, 200);
  assert.equal((await adult("POST", `/posts/${id}/comments`, { body: "hi" })).status, 201);
});

test("one random name per person per thread", db, async () => {
  const [alice, bob] = [visitor(), visitor()];
  const post = (await alice("POST", "/posts", { body: "who am I" })).body;
  assert.match(post.name, /^\w+ \w+$/);
  const first = (await bob("POST", `/posts/${post.id}/comments`, { body: "1" })).body;
  const second = (await bob("POST", `/posts/${post.id}/comments`, { body: "2" })).body;
  const own = (await alice("POST", `/posts/${post.id}/comments`, { body: "3" })).body;
  assert.equal(first.name, second.name);
  assert.notEqual(first.name, post.name);
  assert.deepEqual([own.name, own.op, first.op], [post.name, true, false]);
});

/** Cleanup runs just after the response is sent. */
const emptied = async () => {
  for (let i = 0; i < 100 && stored.size; i++) await new Promise((resolve) => setTimeout(resolve, 20));
  return stored.size === 0;
};
async function published(user: User) {
  const id = (await user("POST", "/posts", { body: "pic", media_ids: [await upload(user)] })).body.id as string;
  await moderate(SAFE);
  // The fake bucket only records writes; these stand for the two checked copies.
  assert.equal(stored.size, 2);
  return id;
}

test("deleting a post, or removing it as admin, erases its files", db, async () => {
  const alice = visitor();
  assert.equal((await alice("DELETE", `/posts/${await published(alice)}`)).status, 200);
  assert.ok(await emptied());
  const id = await published(alice);
  assert.equal((await (await admin())("POST", "/admin/decisions", { target_type: "post", target_id: id, action: "remove" })).status, 200);
  assert.ok(stored.size > 0);
  await expirePreservation();
  assert.ok(await emptied());
});

async function expirePreservation() {
  await sql.query("UPDATE posts SET preserve_until = now() - interval '1 second' WHERE preserve_until IS NOT NULL");
  await app.cleanUp();
}

/** Rows left anywhere for a post, once the cleanup has had time to run. */
async function rowsLeft(id: string) {
  const query = `SELECT (SELECT count(*) FROM posts WHERE id = $1) + (SELECT count(*) FROM media WHERE post_id = $1)
    + (SELECT count(*) FROM comments WHERE post_id = $1) + (SELECT count(*) FROM post_likes WHERE post_id = $1)
    + (SELECT count(*) FROM reports WHERE target_id = $1) AS n`;
  let n = -1;
  for (let i = 0; i < 100 && n !== 0; i++) {
    n = Number((await sql.query(query, [id])).rows[0].n);
    if (n) await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return n;
}

test("deleting a post erases every row about it", db, async () => {
  const [alice, bob] = [visitor(), visitor()];
  const id = await published(alice);
  await bob("PUT", `/posts/${id}/like`);
  await bob("POST", `/posts/${id}/comments`, { body: "hi" });
  await bob("POST", "/reports", { target_type: "post", target_id: id, category: "spam" });
  await alice("DELETE", `/posts/${id}`);
  assert.equal(await rowsLeft(id), 0);
  assert.equal((await sql.query("SELECT 1 FROM media UNION ALL SELECT 1 FROM moderation_results")).rowCount, 0);
  assert.equal(stored.size, 0);
});

test("a post deleted by hand in SQL is cleaned up, but urgent evidence is kept", db, async () => {
  const alice = visitor();
  await sql.query("DELETE FROM posts WHERE id = $1", [await published(alice)]);
  await app.cleanUp();
  assert.equal(stored.size, 0);

  const id = await published(alice);
  await sql.query("INSERT INTO reports (target_type, target_id, category, urgent) VALUES ('post', $1, 'x', true)", [id]);
  await alice("DELETE", `/posts/${id}`);
  await app.cleanUp();
  assert.equal(stored.size, 2);
});
