// The worker holds one secret and no database or storage passwords.
import { setTimeout as sleep } from "node:timers/promises";
import { processImage } from "./process.ts";

const { API_URL = "http://localhost:8080", WEBSITE_ORIGIN = "http://localhost:3000", WORKER_TOKEN } = process.env;
if (!WORKER_TOKEN) throw new Error("WORKER_TOKEN is required");

const timeout = () => AbortSignal.timeout(30_000);
async function api(path: string, body: object) {
  const response = await fetch(`${API_URL}/api/v1/worker/${path}`, {
    method: "POST", signal: timeout(), body: JSON.stringify(body),
    headers: { authorization: `Bearer ${WORKER_TOKEN}`, "content-type": "application/json", origin: WEBSITE_ORIGIN, "x-anon-request": "1" },
  });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return response.json();
}
async function transfer(url: string, data?: Buffer) {
  const response = await fetch(url, data ? { method: "PUT", body: new Uint8Array(data), headers: { "content-type": "image/webp" }, signal: timeout() } : { signal: timeout() });
  if (!response.ok) throw new Error(`storage ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

for (;;) {
  try {
    const { job } = (await api("claim", {})) as { job: { id: string; download_url: string; clean_url: string; thumbnail_url: string } | null };
    if (!job) { await sleep(10_000); continue; }
    const input = await transfer(job.download_url); // A network failure here is retried later.
    const output = await processImage(input).catch(() => null);
    if (output) {
      await transfer(job.clean_url, output.clean);
      await transfer(job.thumbnail_url, output.thumbnail);
    }
    await api(`jobs/${job.id}/result`, { ok: output !== null });
    console.log(JSON.stringify({ job: job.id, ok: output !== null }));
  } catch (error) {
    console.error(JSON.stringify({ error: String(error) }));
    await sleep(10_000);
  }
}
