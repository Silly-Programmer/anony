// Wiring only: combines feature settings and routes. No business logic here.
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { z } from "zod";
import { databaseSchema, loadRaw, logSchema, serverSchema, type Environment } from "./core/config.ts";
import { createServer } from "./core/http.ts";
import { registerSecurity, securitySchema, type SecurityOptions } from "./core/security.ts";
import { createIdentity, identityRoutes, identitySchema, type IdentitySecrets } from "./features/anonymous_identity/index.ts";
import { adminAuth, adminSchema } from "./features/admin_auth/index.ts";
import * as audit from "./features/audit/index.ts";
import * as commentStore from "./features/comments/index.ts";
import { createEnforcement, enforcementRoutes, enforcementSchema } from "./features/enforcement/index.ts";
import * as postStore from "./features/posts/index.ts";
import { transaction } from "./core/database.ts";
import { commentRoutes, commentsSchema } from "./features/comments/index.ts";
import { feedsSchema, validateFeeds } from "./features/feeds/config.ts";
import { feedRoutes } from "./features/feeds/routes.ts";
import { postRoutes, postsSchema } from "./features/posts/index.ts";
import { reactionRoutes, reactionsSchema } from "./features/reactions/index.ts";
import { reportRoutes, reportsSchema } from "./features/reports/index.ts";
import { createS3Storage, type ObjectStorage } from "./core/storage.ts";
import { createEngine, createModeration, moderationRoutes, moderationSchema, type Classifier, type Engine } from "./features/moderation/index.ts";
import { erasePosts } from "./features/erasure/index.ts";
import { healthRoutes } from "./features/health/index.ts";
import { createUploads, uploadRoutes, uploadsSchema, validateUploads } from "./features/uploads/index.ts";

const settingsSchema = z.strictObject({
  server: serverSchema,
  database: databaseSchema,
  log: logSchema,
  security: securitySchema,
  anonymous_identity: identitySchema,
  feeds: feedsSchema,
  posts: postsSchema,
  comments: commentsSchema,
  reactions: reactionsSchema,
  reports: reportsSchema,
  uploads: uploadsSchema,
  moderation: moderationSchema,
  admin_auth: adminSchema,
  enforcement: enforcementSchema,
});

export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_CONFIG_DIR = fileURLToPath(new URL("../../config", import.meta.url));

export function loadSettings(environment: Environment, vars: NodeJS.ProcessEnv): Settings {
  // Hosting providers such as Render announce the port in PORT.
  const withPort = vars.PORT && !vars.APP__SERVER__PORT ? { ...vars, APP__SERVER__PORT: vars.PORT } : vars;
  const settings = settingsSchema.parse(loadRaw(vars.CONFIG_DIR ?? DEFAULT_CONFIG_DIR, environment, withPort));
  validateFeeds(settings.feeds, environment);
  validateUploads(settings.uploads, environment);
  return settings;
}

export interface AppSecrets {
  security: SecurityOptions;
  identity: IdentitySecrets;
  /** Needed only when uploads are enabled. */
  uploads?: { storage: ObjectStorage };
}

/** Reads the storage secrets, failing at startup with the missing name. */
export function loadUploadSecrets(settings: Settings, vars: NodeJS.ProcessEnv): AppSecrets["uploads"] {
  if (!settings.uploads.enabled) return undefined;
  const need = (name: string) => {
    const value = vars[name]?.trim();
    if (!value) throw new Error(`${name} must be set when uploads are enabled (see .env.example)`);
    return value;
  };
  const storage = createS3Storage({
    bucketUrl: need("S3_BUCKET_URL"), region: vars.S3_REGION?.trim() || "auto",
    accessKeyId: need("S3_ACCESS_KEY_ID"), secretAccessKey: need("S3_SECRET_ACCESS_KEY"),
  });
  return { storage };
}

/** `classifier` turns on the moderation engine; without it uploaded images stay pending. */
export function buildApp(settings: Settings, pool: Pool, secrets: AppSecrets, classifier?: Classifier) {
  let engine: Engine | undefined;
  const app = createServer({ ...settings.server, log_level: settings.log.level });
  let cleanUpImages: (() => Promise<void>) | undefined;
  /** Files first, then rows. Whatever fails is picked up by the next run. */
  const cleanUp = async () => {
    await cleanUpImages?.();
    await erasePosts(pool).catch((error) => app.log.error({ err: error }, "post erasure failed"));
  };
  // Deleting a post, or an admin removing one, erases it straight away.
  app.addHook("onResponse", async (request, reply) => {
    const route = `${request.method} ${request.routeOptions.url}`;
    if (reply.statusCode < 300 && ["DELETE /api/v1/posts/:id", "POST /api/v1/admin/decisions"].includes(route)) await cleanUp();
  });
  registerSecurity(app, secrets.security);
  healthRoutes(app, pool);
  if (settings.anonymous_identity.enabled) {
    const identity = createIdentity({
      pool,
      settings: settings.anonymous_identity,
      secrets: secrets.identity,
      cookie: { secure: secrets.security.require_proxy },
      max_tracked_clients: settings.security.max_tracked_clients,
    });
    identityRoutes(app, identity);

    const enforcement = createEnforcement(pool, settings.enforcement);
    const preserveDays = settings.enforcement.preserve_days;
    // One gate for every way of publishing. It must be added before those routes.
    const gated = new Set(["POST /api/v1/posts", "POST /api/v1/posts/:id/comments", "POST /api/v1/uploads"]);
    app.addHook("preHandler", async (request, reply) => {
      if (!gated.has(`${request.method} ${request.routeOptions.url}`)) return;
      const visitor = await identity.identify(request, reply);
      if (visitor) await enforcement.assertAllowed(visitor.id);
    });
    const admin = adminAuth(app, {
      pool, settings: settings.admin_auth, secure: secrets.security.require_proxy,
      max_tracked_clients: settings.security.max_tracked_clients,
      audit: (name, action, details) => audit.record(pool, name, action, details),
    });
    app.get("/api/v1/admin/audit", async (request) => {
      await admin(request);
      return { entries: await audit.recent(pool) };
    });
    enforcementRoutes(app, {
      pool, identity, settings: settings.enforcement, admin,
      restore: async (client, type, id) => {
        if (type === "post") return postStore.restore(client, id);
        const postId = await commentStore.restore(client, id);
        if (postId) await postStore.count(client, ["general", "nsfw"], postId, "reply_count", 1);
      },
    });
    /** An admin refused an image: keep the post, and strike its author if asked to. */
    const onRejected = (postId: string, strike: boolean) =>
      transaction(pool, async (client) => {
        const post = await postStore.forModeration(client, postId);
        await postStore.remove(client, postId, preserveDays);
        if (strike && post?.author_id) {
          await enforcement.strike(client, {
            visitorId: post.author_id, type: "post", targetId: postId, reason: "An image that is not allowed", restorable: false,
          });
        }
      });

    const { posts, comments, reactions, reports, feeds, moderation: rules } = settings;
    const uploads = secrets.uploads && createUploads(pool, secrets.uploads.storage, settings.uploads);
    const moderation = uploads && rules.enabled ? createModeration(pool, uploads, rules, feeds.nsfw_feed_enabled) : undefined;

    // Social features need an identity, so they live inside this block. Each has its own switch.
    const shared = { pool, identity, max_tracked_clients: settings.security.max_tracked_clients };
    const nsfwEnabled = feeds.nsfw_feed_enabled;
    if (posts.enabled) {
      if (uploads) {
        cleanUpImages = () => uploads.cleanUp();
        uploadRoutes(app, { identity, uploads, perHour: settings.uploads.per_hour, maxClients: shared.max_tracked_clients });
      }
      // Without moderation, images stay in quarantine and their posts are never published.
      if (moderation) {
        moderationRoutes(app, { moderation, admin, onRejected });
        if (classifier) {
          engine = createEngine({
            moderation, files: uploads!, classifier, timeoutSeconds: rules.job_timeout_seconds,
            onError: (error) => app.log.error({ err: error }, "moderation engine"),
          });
          // Stops before the database pool is closed.
          app.addHook("onClose", () => engine!.stop());
        }
      }
      postRoutes(app, { ...shared, settings: posts, nsfwEnabled, uploads, queue: moderation });
      feedRoutes(app, { pool, identity, posts, comments, uploads, nsfwEnabled, generalEnabled: feeds.general_feed_enabled });
      if (comments.enabled) commentRoutes(app, { ...shared, settings: comments, nsfwEnabled });
      if (reactions.enabled) reactionRoutes(app, { ...shared, settings: reactions, nsfwEnabled });
      if (reports.enabled) reportRoutes(app, { ...shared, settings: reports, admin, preserveDays, strike: enforcement.strike });
    }
  }
  return Object.assign(app, { engine, cleanUp });
}
