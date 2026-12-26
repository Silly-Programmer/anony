import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { checkDatabase } from "./service.ts";

export function healthRoutes(app: FastifyInstance, pool: Pool): void {
  // Liveness never touches the database, so uptime checks do not wake it.
  app.get("/api/healthz", async () => ({ status: "ok" }));
  app.get("/api/readyz", async () => {
    await checkDatabase(pool);
    return { status: "ready" };
  });
}
