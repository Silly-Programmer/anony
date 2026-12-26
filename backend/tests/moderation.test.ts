import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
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
const ADMIN = "a".repeat(32);
const WORKER = "w".repeat(32);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const stored = new Set<string>();
const storage: ObjectStorage = {
  signedUrl: (method, key) => `https://storage.test/${key}?m=${method}`,
  put: async (key) => void stored.add(key),
  delete: async (key) => void stored.delete(key),
};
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
    adminToken: ADMIN,
    uploads: { storage, workerToken: WORKER },
  });
});
after(async () => {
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
const worker = () => visitor({ authorization: `Bearer ${WORKER}` });
const admin = () => visitor({ authorization: `Bearer ${ADMIN}` });
const upload = async (user: User) => (await user("POST", "/uploads", JPEG)).body.id as string;
const claim = async () => (await worker()("POST", "/worker/claim", {})).body.job;
const finish = (job: { id: string; lease: string }, scores: typeof SAFE) =>
  worker()("POST", `/worker/jobs/${job.id}/result`, { lease: job.lease, ok: true, ...scores, model: "fake", width: 10, height: 10 });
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

  const job = await claim();
  assert.equal(job.id, image);
  assert.equal((await finish(job, SAFE)).status, 200);
  const [post] = await feed(bob);
  assert.equal(post.status, "published");
  assert.match(post.images[0].url, /processed\//);
  assert.ok(!stored.has(`quarantine/${image}`), "the original is deleted");
  await finish(job, EXPLICIT);
  assert.equal((await feed(bob)).length, 1, "a repeated result changes nothing");
});

test("explicit is blocked and suggestive moves to the 18+ section, with no queue", db, async () => {
  const [alice, bob] = [visitor(), visitor()];
  const adult = visitor({ "x-nsfw-ok": "1" });
  await alice("POST", "/posts", { body: "one", media_ids: [await upload(alice)] });
  await finish(await claim(), EXPLICIT);
  assert.deepEqual(await feed(bob), []);
  assert.equal((await feed(alice))[0].status, "removed");

  const moved = (await alice("POST", "/posts", { body: "two", media_ids: [await upload(alice)] })).body.id;
  await finish(await claim(), SUGGESTIVE);
  assert.deepEqual(await feed(bob), []);
  assert.equal((await bob("GET", `/posts/${moved}`)).status, 404);
  assert.equal((await feed(adult, "?rating=nsfw"))[0].id, moved);
  const own = (await alice("GET", `/posts/${moved}`)).body.post;
  assert.deepEqual([own.nsfw, own.status], [true, "published"]);
  assert.equal((await admin()("GET", "/admin/media")).body.media.length, 0);
});

test("a failing image is retried, then held, never published", db, async () => {
  const alice = visitor();
  await alice("POST", "/posts", { body: "x", media_ids: [await upload(alice)] });
  for (let attempt = 1; attempt <= 3; attempt++) {
    const job = await claim();
    await worker()("POST", `/worker/jobs/${job.id}/result`, { lease: job.lease, ok: false, reason: "error" });
  }
  assert.equal(await claim(), null);
  assert.equal((await feed(alice))[0].status, "held");
  const [waiting] = (await admin()("GET", "/admin/media")).body.media;
  assert.equal(waiting.viewable, false);
  assert.equal((await admin()("POST", `/admin/media/${waiting.id}`, { action: "approve" })).status, 409);
});

test("uploads are checked and cannot be borrowed or reused", db, async () => {
  const [alice, bob] = [visitor(), visitor()];
  assert.equal((await alice("POST", "/uploads", Buffer.from("not an image"))).status, 400);
  const image = await upload(alice);
  assert.equal((await bob("POST", "/posts", { body: "mine now", media_ids: [image] })).status, 400);
  assert.equal((await alice("POST", "/posts", { body: "ok", media_ids: [image] })).status, 201);
  assert.equal((await alice("POST", "/posts", { body: "again", media_ids: [image] })).status, 400);
  assert.equal((await sql.query("SELECT 1 FROM posts")).rowCount, 1);
  assert.equal((await visitor()("POST", "/worker/claim", {})).status, 404);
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
