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
import { restoreContent } from "./actions.ts";
import { pauseHours } from "./policy.ts";
import * as pauses from "./pauses.ts";
import * as repository from "./repository.ts";
import { describe } from "../review_context/index.ts";
import * as commentStore from "../comments/index.ts";
import * as postStore from "../posts/index.ts";

export { rejectImagePost } from "./actions.ts";
export { enforcementSchema, type EnforcementSettings } from "./config.ts";

export { activePauses, openAppeals } from "./repository.ts";

/** The later of a strike pause and a pause given by hand. */
async function pausedFor(pool: Pool, visitorId: string): Promise<Date | null> {
  const [strike, manual] = await Promise.all([repository.pausedUntil(pool, visitorId), pauses.until(pool, visitorId)]);
  return strike && manual ? (strike > manual ? strike : manual) : (strike ?? manual);
}

export type Enforcement = ReturnType<typeof createEnforcement>;

export function createEnforcement(pool: Pool, settings: EnforcementSettings) {
  return {
    async strike(client: PoolClient, v: { visitorId: string; type: "post" | "comment"; targetId: string; reason: string; restorable: boolean }) {
      const active = await repository.activeCount(client, v.visitorId, settings.strike_expiry_days);
      await repository.insert(client, { ...v, hours: pauseHours(active, settings.pause_hours) });
    },
    async assertAllowed(visitorId: string): Promise<void> {
      const until = await pausedFor(pool, visitorId);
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
  },
): void {
  const { pool, identity, settings, admin } = deps;
  const appeal = z.strictObject({ violation_id: z.uuid(), text: textSchema(1000) });
  const decision = z.strictObject({ accept: z.boolean() });

  app.get("/api/v1/standing", async (request, reply) => {
    const visitor = await identity.identify(request, reply);
    if (!visitor) return { paused_until: null, strikes: [] };
    const rows = await repository.forVisitor(pool, visitor.id, settings.strike_expiry_days);
    return { paused_until: await pausedFor(pool, visitor.id), strikes: rows.map(view) };
  });

  app.post("/api/v1/appeals", async (request, reply) => {
    const input = parse(appeal, request.body);
    const visitor = await identity.identify(request, reply);
    if (!visitor || !(await repository.appeal(pool, input.violation_id, visitor.id, input.text))) throw notFound();
    return { received: true };
  });

  app.get("/api/v1/admin/violations", async (request) => {
    await admin(request);
    const rows = await repository.forAdmin(pool);
    return {
      violations: await Promise.all(
        rows.map(async (v) => ({ ...view(v), appeal_text: v.appeal_text, content: await describe(pool, v.target_type, v.target_id) })),
      ),
    };
  });

  app.get("/api/v1/admin/pauses", async (request) => {
    await admin(request);
    const rows = await pauses.active(pool);
    return { pauses: await Promise.all(rows.map(async (p) => ({ ...p, content: await describe(pool, p.target_type, p.target_id) }))) };
  });

  // Pauses whoever wrote this, without a strike. Who that is never leaves the server.
  app.post("/api/v1/admin/pauses", async (request) => {
    await admin(request);
    const input = parse(
      z.strictObject({ target_type: z.enum(["post", "comment"]), target_id: z.uuid(), hours: z.number().int().min(1).max(720) }),
      request.body,
    );
    const store = input.target_type === "post" ? postStore : commentStore;
    const content = await store.forModeration(pool, input.target_id);
    if (!content) throw notFound();
    if (!content.author_id) throw new AppError(409, "no_author", "The author of this is no longer known.");
    await pauses.add(pool, content.author_id, input.target_type, input.target_id, input.hours);
    return { done: true };
  });

  app.post("/api/v1/admin/pauses/:id/lift", async (request) => {
    await admin(request);
    if (!(await pauses.lift(pool, idParam(request.params)))) throw notFound();
    return { done: true };
  });

  // accept: lift the strike (also used to lift one by hand). Otherwise the appeal is refused.
  app.post("/api/v1/admin/violations/:id", async (request) => {
    await admin(request);
    const id = idParam(request.params);
    const { accept } = parse(decision, request.body);
    await transaction(pool, async (client) => {
      const violation = await repository.close(client, id, accept);
      if (!violation) throw notFound();
      if (accept && violation.restorable) await restoreContent(client, violation.target_type, violation.target_id);
    });
    return { done: true };
  });
}
export { eraseStrikes } from "./repository.ts";
