// The worker holds one secret and no database or storage passwords. One image at a time keeps memory low.
import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { loadClassifier } from "./classifier.ts";
import { loadConfig } from "./config.ts";
import { runJob, type Job } from "./job.ts";
import { httpTransfer } from "./transfer.ts";

const config = loadConfig(process.env);
if (!config.workerToken) throw new Error("WORKER_TOKEN is required (run: npm run setup)");
const log = (level: string, message: string, extra: object = {}) =>
  console.log(JSON.stringify({ level, time: new Date().toISOString(), message, ...extra }));

const classifier = await loadClassifier(config.model);
log("info", "model loaded", { model: classifier.name });

async function api<T>(path: string, body: object): Promise<T> {
  const response = await fetch(`${config.apiUrl}/api/v1/worker/${path}`, {
    method: "POST", signal: AbortSignal.timeout(30_000), body: JSON.stringify(body),
    headers: {
      authorization: `Bearer ${config.workerToken}`, "content-type": "application/json",
      origin: config.websiteOrigin, "x-anon-request": "1",
    },
  });
  if (!response.ok) {
    throw new Error(response.status === 404
      ? "the API refused the worker: check WORKER_TOKEN, and that uploads are enabled"
      : `API returned ${response.status}`);
  }
  return (await response.json()) as T;
}

let stopping = false;
const stop = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    log("info", "stopping after the current job");
    stopping = true;
    stop.abort();
    health?.close();
  });
}

let lastContact = 0;
const health = config.healthPort
  ? createServer((_request, response) => {
      const ok = Date.now() - lastContact < (config.jobTimeoutSeconds + config.pollSeconds + 60) * 1000;
      response.writeHead(ok ? 200 : 503).end(ok ? "ok" : "no contact with the API");
    }).listen(config.healthPort, "127.0.0.1")
  : undefined;

const pause = (seconds: number) => sleep(seconds * 1000, undefined, { signal: stop.signal }).catch(() => {});

while (!stopping) {
  try {
    const { job } = await api<{ job: Job | null }>("claim", {});
    lastContact = Date.now();
    if (!job) {
      await pause(config.pollSeconds);
      continue;
    }
    const started = Date.now();
    const result = await runJob(job, classifier, httpTransfer, config.jobTimeoutSeconds * 1000);
    await api(`jobs/${job.id}/result`, result);
    log("info", "job done", {
      job: job.id, ms: Date.now() - started,
      ...(result.ok ? { explicit: Number(result.explicit.toFixed(3)), adult: Number(result.adult.toFixed(3)) } : { failed: result.reason }),
    });
  } catch (error) {
    log("error", String(error instanceof Error ? error.message : error));
    await pause(10);
  }
}
