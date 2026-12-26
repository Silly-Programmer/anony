import type { Classifier, Scores } from "./classifier.ts";
import { processImage } from "./image.ts";

export interface Job {
  id: string;
  lease: string;
  download_url: string;
  clean_url: string;
  thumbnail_url: string;
}

export type Result =
  | ({ lease: string; ok: true; model: string; width: number; height: number } & Scores)
  | { lease: string; ok: false; reason: "invalid_image" | "error" };

export interface Transfer {
  download(url: string, signal: AbortSignal): Promise<Buffer>;
  upload(url: string, data: Buffer, signal: AbortSignal): Promise<void>;
}

/**
 * One image from quarantine to verdict. Every problem becomes a result that does not publish:
 * a bad file is "invalid_image", anything else is "error" and the API retries it.
 */
export async function runJob(job: Job, classifier: Classifier, transfer: Transfer, timeoutMs: number): Promise<Result> {
  const signal = AbortSignal.timeout(timeoutMs);
  const failed = (reason: "invalid_image" | "error"): Result => ({ lease: job.lease, ok: false, reason });

  async function work(): Promise<Result> {
    const input = await transfer.download(job.download_url, signal);
    const image = await processImage(input).catch(() => null);
    if (!image) return failed("invalid_image");
    const scores = await classifier.score(image.clean);
    await transfer.upload(job.clean_url, image.clean, signal);
    await transfer.upload(job.thumbnail_url, image.thumbnail, signal);
    return { lease: job.lease, ok: true, ...scores, model: classifier.name, width: image.width, height: image.height };
  }

  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("job timed out")), timeoutMs);
  });
  try {
    return await Promise.race([work(), timeout]);
  } catch (error) {
    console.error(JSON.stringify({ level: "error", job: job.id, error: String(error) }));
    return failed("error");
  } finally {
    clearTimeout(timer);
  }
}
