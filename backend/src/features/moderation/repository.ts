// The only code that touches the moderation_jobs and moderation_results tables.
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { Scores, Verdict } from "./policy.ts";

export interface Job {
  media_id: string;
  lease_token: string;
  attempts: number;
}

export async function enqueue(client: PoolClient, mediaIds: string[]): Promise<void> {
  await client.query(
    "INSERT INTO moderation_jobs (media_id) SELECT unnest($1::uuid[]) ON CONFLICT (media_id) DO NOTHING",
    [mediaIds],
  );
}

/** SKIP LOCKED lets several workers run without taking the same job. */
export async function claim(pool: Pool, maxAttempts: number, leaseSeconds: number): Promise<Job | null> {
  const result = await pool.query<Job>(
    `UPDATE moderation_jobs SET attempts = attempts + 1, lease_token = $3, locked_until = now() + make_interval(secs => $2)
      WHERE id = (SELECT id FROM moderation_jobs
                   WHERE finished_at IS NULL AND attempts < $1 AND run_after <= now()
                     AND (locked_until IS NULL OR locked_until < now())
                   ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
      RETURNING media_id, lease_token, attempts`,
    [maxAttempts, leaseSeconds, randomUUID()],
  );
  return result.rows[0] ?? null;
}

/** Jobs whose last attempt never reported back. */
export async function expired(pool: Pool, maxAttempts: number): Promise<Job[]> {
  const result = await pool.query<Job>(
    `SELECT media_id, lease_token, attempts FROM moderation_jobs
      WHERE finished_at IS NULL AND attempts >= $1 AND locked_until < now() LIMIT 20`,
    [maxAttempts],
  );
  return result.rows;
}

/** When the next unfinished job becomes claimable, or null if there is none. */
export async function nextDue(pool: Pool): Promise<Date | null> {
  const result = await pool.query<{ due: Date | null }>(
    "SELECT min(greatest(run_after, coalesce(locked_until, run_after))) AS due FROM moderation_jobs WHERE finished_at IS NULL",
  );
  return result.rows[0]?.due ?? null;
}

/** Locks the job if this lease is still the current one. */
export async function hold(client: PoolClient, mediaId: string, leaseToken: string): Promise<Job | null> {
  const result = await client.query<Job>(
    `SELECT media_id, lease_token, attempts FROM moderation_jobs
      WHERE media_id = $1 AND lease_token = $2 AND finished_at IS NULL FOR UPDATE`,
    [mediaId, leaseToken],
  );
  return result.rows[0] ?? null;
}

export async function finish(client: PoolClient, mediaId: string, error: string | null): Promise<void> {
  await client.query("UPDATE moderation_jobs SET finished_at = now(), last_error = $2 WHERE media_id = $1", [mediaId, error]);
}

export async function retryLater(client: PoolClient, mediaId: string, delaySeconds: number, error: string): Promise<void> {
  await client.query(
    `UPDATE moderation_jobs SET locked_until = NULL, lease_token = NULL, last_error = $3,
            run_after = now() + make_interval(secs => $2) WHERE media_id = $1`,
    [mediaId, delaySeconds, error],
  );
}

export async function record(client: PoolClient, mediaId: string, model: string, scores: Scores, verdict: Verdict): Promise<void> {
  await client.query("INSERT INTO moderation_results (media_id, model, score, adult_score, verdict) VALUES ($1, $2, $3, $4, $5)", [
    mediaId, model, scores.explicit, scores.adult, verdict,
  ]);
}

export async function latestScores(pool: Pool, mediaIds: string[]): Promise<Map<string, number>> {
  const result = await pool.query<{ media_id: string; score: number }>(
    "SELECT DISTINCT ON (media_id) media_id, score FROM moderation_results WHERE media_id = ANY($1::uuid[]) ORDER BY media_id, id DESC",
    [mediaIds],
  );
  return new Map(result.rows.map((row) => [row.media_id, row.score]));
}
