import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { createThreadedClassifier } from "../src/features/moderation/engine/threaded_classifier.ts";
import { toScores } from "../src/features/moderation/engine/classifier.ts";
import { processImage, toPixels } from "../src/features/moderation/engine/image.ts";
import { runJob, type ImageFiles } from "../src/features/moderation/engine/job.ts";

const picture = (width = 800, height = 600) =>
  sharp({ create: { width, height, channels: 3, background: { r: 255, g: 0, b: 0 } } });
const job = { id: "j", lease: "l" };
const classifier = { name: "fake", score: async () => ({ explicit: 0.05, adult: 0.1 }) };

function memory(input: Buffer) {
  const stored: Record<string, Buffer> = {};
  const transfer: ImageFiles = {
    readOriginal: async () => input,
    saveProcessed: async (_id, clean, thumbnail) => void Object.assign(stored, { clean, thumb: thumbnail }),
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

test("the real model runs in its own thread without blocking the API", async () => {
  const model = await createThreadedClassifier("MobileNetV2Mid", 60);
  let ticks = 0;
  const timer = setInterval(() => (ticks += 1), 10);
  const scores = await model.score(await picture(224, 224).png().toBuffer());
  clearInterval(timer);
  await model.close!();
  assert.ok(scores.explicit >= 0 && scores.adult <= 1);
  assert.ok(ticks > 0, "the main thread kept running");
});
