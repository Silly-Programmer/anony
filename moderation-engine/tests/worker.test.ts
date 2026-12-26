import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { toScores } from "../src/classifier.ts";
import { processImage, toPixels } from "../src/image.ts";
import { runJob, type Transfer } from "../src/job.ts";

const picture = (width = 800, height = 600) =>
  sharp({ create: { width, height, channels: 3, background: { r: 255, g: 0, b: 0 } } });
const job = { id: "j", lease: "l", download_url: "in", clean_url: "clean", thumbnail_url: "thumb" };
const classifier = { name: "fake", score: async () => ({ explicit: 0.05, adult: 0.1 }) };

function memory(input: Buffer) {
  const stored: Record<string, Buffer> = {};
  const transfer: Transfer = {
    download: async () => input,
    upload: async (url, data) => void (stored[url] = data),
  };
  return { transfer, stored };
}

test("metadata is stripped and sizes are limited", async () => {
  const input = await picture(3000, 1000).withExif({ IFD0: { Copyright: "secret" } }).jpeg().toBuffer();
  assert.ok((await sharp(input).metadata()).exif);
  const out = await processImage(input);
  assert.equal((await sharp(out.clean).metadata()).exif, undefined);
  assert.deepEqual([out.width, out.height], [2048, 683]);
  assert.equal((await sharp(out.thumbnail).metadata()).width, 400);
});

test("non-images and other formats are refused", async () => {
  await assert.rejects(processImage(Buffer.from("not an image")));
  await assert.rejects(processImage(await picture().gif().toBuffer()));
});

test("pixels are raw RGB, and classes combine into two scores", async () => {
  const pixels = await toPixels(await picture().png().toBuffer(), 4);
  assert.deepEqual([...pixels.subarray(0, 3)], [255, 0, 0]);
  const classes = { Drawing: 0.1, Neutral: 0.2, Porn: 0.3, Hentai: 0.1, Sexy: 0.3 };
  const scores = toScores(Object.entries(classes).map(([className, probability]) => ({ className, probability })));
  assert.deepEqual([scores.explicit.toFixed(2), scores.adult.toFixed(2)], ["0.40", "0.70"]);
  assert.throws(() => toScores([]));
});

test("a good job uploads both copies and reports a score", async () => {
  const { transfer, stored } = memory(await picture().jpeg().toBuffer());
  const result = await runJob(job, classifier, transfer, 10_000);
  assert.ok(result.ok && result.explicit === 0.05 && result.width === 800);
  assert.deepEqual(Object.keys(stored).sort(), ["clean", "thumb"]);
});

test("failures never produce a score", async () => {
  const bad = await runJob(job, classifier, memory(Buffer.from("junk")).transfer, 10_000);
  assert.deepEqual(bad, { lease: "l", ok: false, reason: "invalid_image" });
  const broken = { name: "broken", score: async () => { throw new Error("model failed"); } };
  const failed = await runJob(job, broken, memory(await picture().png().toBuffer()).transfer, 10_000);
  assert.deepEqual(failed, { lease: "l", ok: false, reason: "error" });
  const slow = { name: "slow", score: () => new Promise<never>(() => {}) };
  const timedOut = await runJob(job, slow, memory(await picture().png().toBuffer()).transfer, 100);
  assert.deepEqual(timedOut, { lease: "l", ok: false, reason: "error" });
});
