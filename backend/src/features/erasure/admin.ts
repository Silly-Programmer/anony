// An admin's "delete forever": every row and stored file, at once.
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { transaction } from "../../core/database.ts";
import { AppError } from "../../core/errors.ts";
import { parse } from "../../core/input.ts";
import type { AdminGuard } from "../admin_auth/index.ts";
import * as comments from "../comments/index.ts";
import { eraseStrikes } from "../enforcement/index.ts";
import * as posts from "../posts/index.ts";
import * as reports from "../reports/index.ts";
import * as media from "../uploads/index.ts";

export function eraseRoutes(app: FastifyInstance, deps: {
  pool: Pool; admin: AdminGuard; files: media.Uploads | undefined; preserveDays: number;
}): void {
  const { pool, files } = deps;

  app.delete("/api/v1/admin/content/:type/:id", async (request) => {
    await deps.admin(request);
    const { type, id } = parse(z.object({ type: z.enum(["post", "comment"]), id: z.uuid() }), request.params);
    const images = type === "post" ? await media.allFor(pool, id) : [];

    const targets = (client: Parameters<typeof comments.subtree>[0]) =>
      type === "post"
        ? comments.under(client, [id]).then((replies) => [id, ...replies.map((reply) => reply.id)])
        : comments.subtree(client, id).then((tree) => tree.map((reply) => reply.id));
    const check = async (client: Parameters<typeof comments.subtree>[0]) => {
      if (images.some((image) => image.status === "escalated") || (await reports.mustKeep(client, await targets(client), deps.preserveDays))) {
        throw new AppError(409, "must_keep", "This may be evidence you must keep. If the urgent report is false, dismiss it first.");
      }
    };

    // Check before touching files, then delete files first so none is left without a record.
    await transaction(pool, check);
    if (images.length && !files) throw new AppError(409, "no_storage", "Turn uploads on so the image files can be deleted too.");
    const ids = images.map((image) => image.id);
    await files?.removeFiles(ids);

    await transaction(pool, async (client) => {
      await check(client);
      const all = await targets(client);
      await reports.erase(client, all);
      await eraseStrikes(client, all);
      if (type === "post") {
        await media.eraseRows(client, [id]);
        await posts.erase(client, [id]);
        return;
      }
      const tree = await comments.subtree(client, id);
      if (!tree.length) return;
      await comments.erase(client, id);
      await posts.adjustReplies(client, tree[0]!.post_id, -tree.filter((reply) => reply.visible).length);
    });
    // Again, in case an image check was writing copies while we deleted.
    await files?.removeFiles(ids).catch((error) => request.log.error({ err: error }, "second file removal failed"));
    return { erased: true };
  });
}
