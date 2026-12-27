import type { WorkerResult } from "../service.ts";
import type { Classifier } from "./classifier.ts";
import { processImage } from "./image.ts";

export interface Job {
  id: string;
  lease: string;
}

/** Where the engine reads the quarantined original and writes the checked copies. */
export interface ImageFiles {
  readOriginal(id: string, signal: AbortSignal): Promise<Buffer>;
  saveProcessed(id: string, clean: Buffer, thumbnail: Buffer): Promise<void>;
}

/**
 * One image from quarantine to verdict. Every problem becomes a result that does not publish:
 * a bad file is "invalid_image", anything else is "error" and is retried.
 */
export async function runJob(job: Job, classifier: Classifier, files: ImageFiles, timeoutMs: number): Promise<WorkerResult> {
  const signal = AbortSignal.timeout(timeoutMs);
  const failed = (reason: "invalid_image" | "error"): WorkerResult => ({ lease: job.lease, ok: false, reason });

  async function work(): Promise<WorkerResult> {
    const input = await files.readOriginal(job.id, signal);
    const image = await processImage(input).catch(() => null);
    if (!image) return failed("invalid_image");
    const scores = await classifier.score(image.clean);
    signal.throwIfAborted();
    await files.saveProcessed(job.id, image.clean, image.thumbnail);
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
