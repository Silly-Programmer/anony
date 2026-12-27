import { Worker } from "node:worker_threads";
import type { Classifier, Scores } from "./classifier.ts";

interface Reply {
  id?: number;
  ready?: string;
  scores?: Scores;
  error?: string;
}

/** Loads the model in a separate thread. A crashed or stuck thread is replaced on the next image. */
export function createThreadedClassifier(model: string, timeoutSeconds: number): Classifier & { warm(): Promise<void> } {
  let thread: Promise<{ worker: Worker; name: string }> | undefined;
  let nextId = 0;

  function start() {
    const worker = new Worker(new URL("./model_thread.ts", import.meta.url), { workerData: { model } });
    const ready = new Promise<{ worker: Worker; name: string }>((resolve, reject) => {
      worker.once("message", (reply: Reply) => resolve({ worker, name: reply.ready! }));
      worker.once("error", reject);
      worker.once("exit", (code) => reject(new Error(`model thread stopped (${code})`)));
    });
    // Without a permanent listener, a later thread error would crash the API.
    worker.on("error", (error) => console.error(`model thread failed: ${error.message}`));
    worker.on("exit", () => {
      if (thread === ready) thread = undefined;
    });
    return ready;
  }

  const current = () => (thread ??= start());
  return {
    name: `nsfwjs ${model}`,
    /** Loads the model now instead of on the first image. */
    async warm() {
      await current();
    },
    async score(image) {
      const { worker } = await current();
      const id = ++nextId;
      return new Promise<Scores>((resolve, reject) => {
        const done = () => {
          clearTimeout(timer);
          worker.off("message", onMessage);
          worker.off("exit", onExit);
        };
        const onMessage = (reply: Reply) => {
          if (reply.id !== id) return;
          done();
          if (reply.scores) resolve(reply.scores);
          else reject(new Error(reply.error));
        };
        const onExit = () => {
          done();
          reject(new Error("model thread stopped"));
        };
        const timer = setTimeout(() => void worker.terminate(), timeoutSeconds * 1000);
        worker.on("message", onMessage);
        worker.on("exit", onExit);
        worker.postMessage({ id, image });
      });
    },
    async close() {
      const running = await thread?.catch(() => undefined);
      await running?.worker.terminate();
    },
  };
}
