// The only code that reads or writes the identity tables.
import type { Pool } from "pg";

export interface VisitorRow {
  id: string;
  expires_at: Date;
  renewal_due: boolean;
}

export async function findActive(pool: Pool, hash: Buffer, renewAfterHours: number): Promise<VisitorRow | null> {
  const result = await pool.query<VisitorRow>(
    `SELECT id, expires_at, last_seen_at < now() - make_interval(hours => $2) AS renewal_due
       FROM anonymous_visitors WHERE token_hash = $1 AND expires_at > now()`,
    [hash, renewAfterHours],
  );
  return result.rows[0] ?? null;
}

export async function insertVisitor(pool: Pool, hash: Buffer, ipHmac: Buffer, days: number): Promise<VisitorRow> {
  const result = await pool.query<VisitorRow>(
    `WITH visitor AS (
       INSERT INTO anonymous_visitors (token_hash, expires_at)
       VALUES ($1, now() + make_interval(days => $3))
       RETURNING id, expires_at
     ), signal AS (
       INSERT INTO ip_signals (visitor_id, ip_hmac) SELECT id, $2 FROM visitor
     )
     SELECT id, expires_at, false AS renewal_due FROM visitor`,
    [hash, ipHmac, days],
  );
  return result.rows[0]!;
}

export async function renew(pool: Pool, id: string, ipHmac: Buffer, days: number): Promise<Date | null> {
  const result = await pool.query<{ expires_at: Date }>(
    `WITH visitor AS (
       UPDATE anonymous_visitors SET last_seen_at = now(), expires_at = now() + make_interval(days => $3)
        WHERE id = $1 AND expires_at > now()
       RETURNING id, expires_at
     ), signal AS (
       INSERT INTO ip_signals (visitor_id, ip_hmac) SELECT id, $2 FROM visitor ON CONFLICT DO NOTHING
     )
     SELECT expires_at FROM visitor`,
    [id, ipHmac, days],
  );
  return result.rows[0]?.expires_at ?? null;
}

export async function expire(pool: Pool, hash: Buffer): Promise<void> {
  await pool.query("UPDATE anonymous_visitors SET expires_at = now() WHERE token_hash = $1", [hash]);
}

/** Content outlives its author: the author column becomes NULL (migration 0003). */
export async function purge(pool: Pool, signalDays: number): Promise<void> {
  await pool.query("DELETE FROM ip_signals WHERE seen_on < current_date - $1::int", [signalDays]);
  await pool.query("DELETE FROM anonymous_visitors WHERE expires_at < now() - interval '30 days'");
}
