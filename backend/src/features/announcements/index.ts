// One site-wide notice. The only code that touches the announcement table.
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { parse } from "../../core/input.ts";
import type { AdminGuard } from "../admin_auth/index.ts";

export function announcementRoutes(app: FastifyInstance, pool: Pool, admin: AdminGuard): void {
  const body = z.strictObject({ message: z.string().trim().max(280, "Keep the notice under 280 characters.") });
  const current = async (): Promise<string> => (await pool.query("SELECT message FROM announcement")).rows[0]?.message ?? "";

  app.get("/api/v1/announcement", async () => ({ message: await current() }));

  // An empty message takes the notice down.
  app.put("/api/v1/admin/announcement", async (request) => {
    await admin(request);
    const { message } = parse(body, request.body);
    await pool.query(
      `INSERT INTO announcement (message) VALUES ($1)
       ON CONFLICT (one) DO UPDATE SET message = $1, updated_at = now()`,
      [message],
    );
    return { message };
  });
}
