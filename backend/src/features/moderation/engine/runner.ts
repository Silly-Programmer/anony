// The in-process job loop. One image at a time keeps memory low.
import { setTimeout as sleep } from "node:timers/promises";
import type { Moderation } from "../service.ts";
import type { Classifier } from "./classifier.ts";
import { runJob, type ImageFiles } from "./job.ts";

export type Engine = ReturnType<typeof createEngine>;

export function createEngine(deps: {
  moderation: Moderation;
  files: ImageFiles;
  classifier: Classifier;
  timeoutSeconds: number;
  onError: (error: unknown) => void;
}) {
  const stop = new AbortController();
  let loop: Promise<void> | undefined;

  /** Handles at most one job. False means there was nothing to do. */
  async function processNext(): Promise<boolean> {
    const job = await deps.moderation.claim();
    if (!job) return false;
    const result = await runJob(job, deps.classifier, deps.files, deps.timeoutSeconds * 1000);
    await deps.moderation.complete(job.id, result);
    console.log(JSON.stringify({
      level: "info", message: "image checked", job: job.id, memory_mb: Math.round(process.memoryUsage().rss / 1048576),
      ...(result.ok ? { explicit: Number(result.explicit.toFixed(3)), adult: Number(result.adult.toFixed(3)) } : { failed: result.reason }),
    }));
    return true;
  }

  const pause = (ms: number) => sleep(ms, undefined, { signal: stop.signal }).catch(() => {});

  async function run(): Promise<void> {
    while (!stop.signal.aborted) {
      try {
        // Idle checks cost nothing: claim() only queries the database when work is due.
        if (!(await processNext())) await pause(2000);
      } catch (error) {
        deps.onError(error);
        await pause(10_000);
      }
    }
  }

  return {
    processNext,
    start() {
      loop ??= run();
    },
    /** Finishes the current job first. */
    async stop() {
      stop.abort();
      await loop;
      await deps.classifier.close?.();
    },
  };
}
