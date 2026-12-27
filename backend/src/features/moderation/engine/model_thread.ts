// Runs in its own thread: the model is heavy, synchronous JavaScript and would freeze the API.
import { parentPort, workerData } from "node:worker_threads";
import { loadClassifier } from "./classifier.ts";

const port = parentPort!;
const classifier = await loadClassifier(workerData.model);
port.on("message", async ({ id, image }: { id: number; image: Uint8Array }) => {
  try {
    port.postMessage({ id, scores: await classifier.score(Buffer.from(image)) });
  } catch (error) {
    port.postMessage({ id, error: String(error) });
  }
});
port.postMessage({ ready: classifier.name });
