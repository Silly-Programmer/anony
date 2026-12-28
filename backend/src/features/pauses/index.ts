// Manual pauses given by an admin, without a strike.
import type { FastifyInstance } from "fastify";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { transaction } from "../../core/database.ts";
import { idParam, notFound, parse } from "../../core/input.ts";
import type { AdminGuard } from "../admin_auth/index.ts";
import type { Identity } from "../anonymous_identity/index.ts";

export async function activePauses(pool: Pool): Promise<number> {
  return (await pool.query("SELECT count(*)::int AS n FROM pauses WHERE lifted_at IS NULL AND until > now()")).rows[0].n;
}

export async function until(pool: Pool, visitorId: string): Promise<Date | null> {
  const result = await pool.query(
    "SELECT max(until) AS until FROM pauses WHERE visitor_id = $1 AND lifted_at IS NULL AND until > now()",
    [visitorId],
  );
  return result.rows[0]?.until ?? null;
}

export async function listOpen(pool: Pool) {
  return (await pool.query(
    `SELECT p.id, p.target_type, p.target_id, p.until, p.created_at
       FROM pauses p WHERE p.lifted_at IS NULL AND p.until > now() ORDER BY p.until DESC LIMIT 200`,
  )).rows;
}

export async function lift(pool: PoolClient, id: string): Promise<boolean> {
  const res = await pool.query("UPDATE pauses SET lifted_at = now() WHERE id = $1 AND lifted_at IS NULL", [id]);
  return res.rowCount === 1;
}

export function pauseRoutes(
  app: FastifyInstance,
  deps: { pool: Pool; identity: Identity; admin: AdminGuard; max_tracked_clients: number },
) {
  const { pool, admin } = deps;
  const body = z.strictObject({
    target_type: z.enum(["post", "comment"]),
    target_id: z.uuid(),
    hours: z.number().int().min(1).max(720),
  });

  app.post("/api/v1/admin/pauses", async (request) => {
    await admin(request);
    const input = parse(body, request.body);
    const row = input.target_type === "post"
      ? await pool.query("SELECT author_id FROM posts WHERE id = $1", [input.target_id])
      : await pool.query("SELECT author_id FROM comments WHERE id = $1", [input.target_id]);
    const visitor = row.rows[0]?.author_id ?? null;
    if (!visitor) throw notFound();
    await pool.query(
      "INSERT INTO pauses (visitor_id, target_type, target_id, until) VALUES ($1,$2,$3, now() + make_interval(hours => $4))",
      [visitor, input.target_type, input.target_id, input.hours],
    );
    return { paused: true };
  });

  app.get("/api/v1/admin/pauses", async (request) => {
    await admin(request);
    return { pauses: await listOpen(pool) };
  });

  app.post("/api/v1/admin/pauses/:id/lift", async (request) => {
    await admin(request);
    const ok = await transaction(pool, async (client) => lift(client, idParam(request.params)));
    if (!ok) throw notFound();
    return { lifted: true };
  });
}
