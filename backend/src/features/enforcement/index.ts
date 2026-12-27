// Strikes, pauses and appeals.
import type { FastifyInstance } from "fastify";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { transaction } from "../../core/database.ts";
import { AppError } from "../../core/errors.ts";
import { idParam, notFound, parse, textSchema } from "../../core/input.ts";
import type { AdminGuard } from "../admin_auth/index.ts";
import type { Identity } from "../anonymous_identity/index.ts";
import type { EnforcementSettings } from "./config.ts";
import { pauseHours } from "./policy.ts";
import * as repository from "./repository.ts";

export { enforcementSchema, type EnforcementSettings } from "./config.ts";
export { pauseHours } from "./policy.ts";

export type Enforcement = ReturnType<typeof createEnforcement>;

export function createEnforcement(pool: Pool, settings: EnforcementSettings) {
  return {
    async strike(client: PoolClient, v: { visitorId: string; type: "post" | "comment"; targetId: string; reason: string; restorable: boolean }) {
      const active = await repository.activeCount(client, v.visitorId, settings.strike_expiry_days);
      await repository.insert(client, { ...v, hours: pauseHours(active, settings.pause_hours) });
    },
    async assertAllowed(visitorId: string): Promise<void> {
      const until = await repository.pausedUntil(pool, visitorId);
      if (until) throw new AppError(403, "paused", `Posting is paused until ${until.toISOString().slice(0, 16).replace("T", " ")} UTC.`);
    },
  };
}

const view = (v: repository.Violation) => ({
  id: v.id,
  reason: v.reason,
  created_at: v.created_at,
  paused_until: v.paused_until,
  reversed: v.reversed_at !== null,
  appeal: v.appeal_state,
});

export function enforcementRoutes(
  app: FastifyInstance,
  deps: {
    pool: Pool; identity: Identity; settings: EnforcementSettings; admin: AdminGuard;
    /** Puts removed content back. Supplied by app.ts. */
    restore: (client: PoolClient, type: "post" | "comment", id: string) => Promise<void>;
  },
): void {
  const { pool, identity, settings, admin } = deps;
  const appeal = z.strictObject({ violation_id: z.uuid(), text: textSchema(1000) });
  const decision = z.strictObject({ accept: z.boolean() });

  app.get("/api/v1/standing", async (request, reply) => {
    const visitor = await identity.identify(request, reply);
    if (!visitor) return { paused_until: null, strikes: [] };
    const rows = await repository.forVisitor(pool, visitor.id, settings.strike_expiry_days);
    return { paused_until: await repository.pausedUntil(pool, visitor.id), strikes: rows.map(view) };
  });

  app.post("/api/v1/appeals", async (request, reply) => {
    const input = parse(appeal, request.body);
    const visitor = await identity.identify(request, reply);
    if (!visitor || !(await repository.appeal(pool, input.violation_id, visitor.id, input.text))) throw notFound();
    return { received: true };
  });

  app.get("/api/v1/admin/violations", async (request) => {
    await admin(request);
    return { violations: (await repository.forAdmin(pool)).map((v) => ({ ...view(v), appeal_text: v.appeal_text })) };
  });

  // accept: lift the strike (also used to lift one by hand). Otherwise the appeal is refused.
  app.post("/api/v1/admin/violations/:id", async (request) => {
    await admin(request);
    const id = idParam(request.params);
    const { accept } = parse(decision, request.body);
    await transaction(pool, async (client) => {
      const violation = await repository.close(client, id, accept);
      if (!violation) throw notFound();
      if (accept && violation.restorable) await deps.restore(client, violation.target_type, violation.target_id);
    });
    return { done: true };
  });
}
