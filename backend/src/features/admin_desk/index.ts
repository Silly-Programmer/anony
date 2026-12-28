// Admin screen endpoints that combine several features: totals, browsing and search.
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { parse } from "../../core/input.ts";
import type { AdminGuard } from "../admin_auth/index.ts";
import * as comments from "../comments/index.ts";
import { activePauses, openAppeals } from "../enforcement/index.ts";
import * as posts from "../posts/index.ts";
import { countOpen, dismissed } from "../reports/index.ts";
import { describe } from "../review_context/index.ts";
import { heldCount } from "../uploads/index.ts";

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export function adminDeskRoutes(app: FastifyInstance, pool: Pool, admin: AdminGuard): void {
  app.get("/api/v1/admin/overview", async (request) => {
    await admin(request);
    const [reports, appeals, images, today, pauses] = await Promise.all([
      countOpen(pool), openAppeals(pool), heldCount(pool), posts.countRecent(pool), activePauses(pool),
    ]);
    return { open_reports: reports, open_appeals: appeals, held_images: images, posts_today: today, active_pauses: pauses };
  });

  // No query: newest posts and replies. A query: the post or reply with that id or link.
  app.get("/api/v1/admin/content", async (request) => {
    await admin(request);
    const { q } = parse(z.object({ q: z.string().max(300).default("") }), request.query);
    let targets: Array<{ type: "post" | "comment"; id: string }>;
    if (q.trim()) {
      const id = UUID.exec(q)?.[0];
      const replies = id ? await comments.thread(pool, id) : [];
      targets = id ? [{ type: "post", id }, { type: "comment", id }, ...replies.map((r) => ({ type: "comment" as const, id: r.id }))] : [];
    } else {
      const [newPosts, newReplies] = await Promise.all([posts.recentIds(pool, 20), comments.recentIds(pool, 20)]);
      targets = [...newPosts.map((id) => ({ type: "post" as const, id })), ...newReplies.map((id) => ({ type: "comment" as const, id }))];
    }
    const items = (await Promise.all(targets.slice(0, 100).map((t) => describe(pool, t.type, t.id)))).filter((item) => item !== null);
    if (!q.trim()) items.sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
    return { items };
  });

  // What is being held for legal reasons, and what was reported but dismissed.
  app.get("/api/v1/admin/kept", async (request) => {
    await admin(request);
    const { view, limit } = parse(
      z.object({ view: z.enum(["preserved", "dismissed"]).default("preserved"), limit: z.coerce.number().int().min(1).max(1000).default(50) }),
      request.query,
    );
    let rows: Array<{ type: "post" | "comment"; id: string; keep_until: Date | null; categories: string[] }>;
    if (view === "preserved") {
      const [p, c] = await Promise.all([posts.preserved(pool, limit + 1), comments.preserved(pool, limit + 1)]);
      rows = [...p.map((r) => ({ ...r, type: "post" as const, categories: [] })), ...c.map((r) => ({ ...r, type: "comment" as const, categories: [] }))]
        .sort((a, b) => b.keep_until.getTime() - a.keep_until.getTime());
    } else {
      rows = (await dismissed(pool, limit + 1)).map((r) => ({ type: r.target_type, id: r.target_id, keep_until: null, categories: r.categories }));
    }
    const items = await Promise.all(
      rows.slice(0, limit).map(async (r) => ({ ...r, content: await describe(pool, r.type, r.id) })),
    );
    return { items, more: rows.length > limit };
  });
}
