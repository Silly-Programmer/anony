import assert from "node:assert/strict";
import { test } from "node:test";
import { createLikeQueue } from "./likeQueue.ts";

const wait = () => new Promise((resolve) => setTimeout(resolve, 20));

function setup(refuse = false) {
  const sent: boolean[] = [];
  const shown: number[] = [];
  const queue = createLikeQueue({
    delayMs: 5,
    send: async (_, liked) => { sent.push(liked); if (refuse) throw new Error("no"); },
    show: (_, state) => shown.push(state.count),
    fail: () => {},
  });
  return { queue, sent, shown };
}

test("many taps send at most the final state", async () => {
  const { queue, sent } = setup();
  const start = { liked: false, count: 3 };
  queue.toggle("a", start); queue.toggle("a", start);
  await wait();
  assert.deepEqual(sent, []);
  queue.toggle("a", start); queue.toggle("a", start); queue.toggle("a", start);
  await wait();
  assert.deepEqual(sent, [true]);
});

test("a refused like is undone", async () => {
  const { queue, shown } = setup(true);
  queue.toggle("a", { liked: false, count: 3 });
  await wait();
  assert.deepEqual(shown, [4, 3]);
});
