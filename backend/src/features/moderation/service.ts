import type { Pool, PoolClient } from "pg";
import { transaction } from "../../core/database.ts";
import { notFound } from "../../core/input.ts";
import { AppError } from "../../core/errors.ts";
import * as posts from "../posts/index.ts";
import * as media from "../uploads/index.ts";
import type { Uploads } from "../uploads/index.ts";
import type { ModerationSettings } from "./config.ts";
import { decide, postStatusFor, verdictFor } from "./policy.ts";
import * as repository from "./repository.ts";

export type WorkerResult =
  | { lease: string; ok: true; explicit: number; adult: number; model: string; width: number; height: number }
  | { lease: string; ok: false; reason: "invalid_image" | "error" };

export type Moderation = ReturnType<typeof createModeration>;

export function createModeration(pool: Pool, uploads: Uploads, settings: ModerationSettings, nsfwEnabled: boolean, notify?: (event: { type: "post-new" | "post-changed" | "post-removed" | "comment-new"; id: string; postId?: string; nsfw?: boolean }) => void, invalidate?: () => void) {
  // Remembering when work is due avoids waking a sleeping database on every poll.
  let dueAt = 0;
  let wakes = 0;
  const wake = () => {
    wakes += 1;
    dueAt = 0;
  };

  async function apply(client: PoolClient, mediaId: string, status: media.MediaStatus, size?: { width: number; height: number }) {
    const image = await media.find(client, mediaId);
    if (!image?.post_id) {
      await media.setResult(client, mediaId, status, size);
      return;
    }
    await posts.lock(client, image.post_id);
    await media.setResult(client, mediaId, status, size);
    await posts.setStatus(client, image.post_id, postStatusFor(await media.statusesFor(client, image.post_id)));
  }

  /** Never publishes on failure: after the last attempt a person has to look. */
  async function giveUp(job: repository.Job, reason: string): Promise<void> {
    await transaction(pool, async (client) => {
      if (!(await repository.hold(client, job.media_id, job.lease_token))) return;
      await apply(client, job.media_id, "held");
      await repository.finish(client, job.media_id, reason);
    });
  }

  return {
    wake,
    enqueue: repository.enqueue,

    async claim() {
      if (Date.now() < dueAt) return null;
      const seen = wakes;
      for (const job of await repository.expired(pool, settings.max_attempts)) await giveUp(job, "worker did not finish");
      const job = await repository.claim(pool, settings.max_attempts, settings.lease_seconds);
      if (job) return { id: job.media_id, lease: job.lease_token };
      const next = await repository.nextDue(pool);
      const sweep = Date.now() + settings.idle_sweep_minutes * 60_000;
      // An upload that arrived while we were looking must not be put to sleep.
      if (seen === wakes) dueAt = next ? Math.min(next.getTime(), sweep) : sweep;
      return null;
    },

    async complete(mediaId: string, result: WorkerResult): Promise<void> {
      const done = await transaction(pool, async (client) => {
        const job = await repository.hold(client, mediaId, result.lease);
        // A late or repeated result changes nothing.
        if (!job) return false;

        if (result.ok) {
          const image = await media.find(client, mediaId);
          const post = image?.post_id ? await posts.forModeration(client, image.post_id) : null;
          const verdict = verdictFor(result, settings);
          await repository.record(client, mediaId, result.model, result, verdict);
          const outcome = decide(verdict, post?.rating ?? "general", settings, nsfwEnabled);
          await apply(client, mediaId, outcome.status, result);
          // The rating only ever moves towards 18+, so a later safe image cannot move it back.
          if (image?.post_id && outcome.rating === "nsfw") await posts.moveToSensitive(client, image.post_id);
          await repository.finish(client, mediaId, null);
          if (image?.post_id) {
            invalidate?.();
            notify?.({ type: "post-changed", id: image.post_id });
          }
        } else if (result.reason === "invalid_image") {
          await apply(client, mediaId, "rejected");
          await repository.finish(client, mediaId, result.reason);
        } else if (job.attempts >= settings.max_attempts) {
          await apply(client, mediaId, "held");
          await repository.finish(client, mediaId, result.reason);
        } else {
          await repository.retryLater(client, mediaId, settings.retry_delay_seconds * job.attempts, result.reason);
          return false;
        }
        return true;
      });
      wake();
      // The original still carries EXIF (including location), so it goes as soon as it is not needed.
      if (done) {
        await uploads.removeOriginal(mediaId).catch(() => {});
        await uploads.cleanUp();
      }
    },

    /** A post's images for an admin, including ones the public cannot see. */
    async imagesFor(postId: string) {
      // Width is only set once a checked copy exists.
      return (await media.storedFor(pool, postId)).map((row) => ({ ...uploads.view(row), viewable: row.width !== null }));
    },

    async reviewQueue() {
      const held = await media.held(pool);
      const scores = await repository.latestScores(pool, held.map((row) => row.id));
      return Promise.all(
        held.map(async (row) => {
          const post = row.post_id ? await posts.forModeration(pool, row.post_id) : null;
          return {
            ...uploads.view(row),
            // Width is only set once the worker has made a clean copy.
            viewable: row.width !== null,
            score: scores.get(row.id) ?? null,
            post: post && { id: row.post_id, body: post.body, rating: post.rating },
          };
        }),
      );
    },

    async decide(mediaId: string, approve: boolean): Promise<string | null> {
      const postId = await transaction(pool, async (client) => {
        const image = await media.find(client, mediaId);
        if (image?.status !== "held") throw notFound();
        if (approve && image.width === null) {
          throw new AppError(409, "not_checked", "This image was never processed, so it can only be rejected.");
        }
        await apply(client, mediaId, approve ? "approved" : "rejected");
        return image.post_id;
      });
      if (!approve) {
        await uploads.cleanUp();
      }
      return postId;
    },
  };
}
