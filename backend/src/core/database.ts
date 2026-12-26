import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const MIGRATIONS = new URL("../../migrations/", import.meta.url);

/** Connects on first use, so the API can start while the database is down or asleep. */
export function createPool(url: string, config: {
  max_connections: number;
  acquire_timeout_seconds: number;
  query_timeout_seconds: number;
}): pg.Pool {
  const pool = new pg.Pool({
    connectionString: url,
    max: config.max_connections,
    connectionTimeoutMillis: config.acquire_timeout_seconds * 1000,
    idleTimeoutMillis: 60_000,
    // Enforced by the client: pooled Neon connections refuse a statement_timeout startup setting.
    query_timeout: config.query_timeout_seconds * 1000,
  });
  // Without a listener, a dropped idle connection would crash the process.
  pool.on("error", (error) => console.warn("idle database connection lost:", error.message));
  return pool;
}

/** Applies new .sql files in name order, all in one transaction. Use the direct URL. */
export async function migrate(url: string): Promise<void> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("BEGIN");
    // Stops two instances from migrating at the same time; released at commit.
    await client.query("SELECT pg_advisory_xact_lock(727274)");
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    const done = new Set((await client.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
    for (const name of (await readdir(MIGRATIONS)).filter((n) => n.endsWith(".sql")).sort()) {
      if (done.has(name)) continue;
      await client.query(await readFile(new URL(name, MIGRATIONS), "utf8"));
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
    }
    await client.query("COMMIT");
  } finally {
    // Closing the connection rolls back anything not committed.
    await client.end();
  }
}

/** Runs work on one connection, committing only if all of it succeeds. */
export async function transaction<T>(pool: pg.Pool, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => (broken = true));
    throw error;
  } finally {
    // A connection that could not roll back is thrown away, not reused.
    client.release(broken);
  }
}
