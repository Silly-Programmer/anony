// Wiring only: combines feature settings and routes. No business logic here.
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { z } from "zod";
import { databaseSchema, loadRaw, logSchema, serverSchema, type Environment } from "./core/config.ts";
import { createServer } from "./core/http.ts";
import { registerSecurity, securitySchema, type SecurityOptions } from "./core/security.ts";
import { createIdentity, identityRoutes, identitySchema, type IdentitySecrets } from "./features/anonymous_identity/index.ts";
import { commentRoutes, commentsSchema } from "./features/comments/index.ts";
import { feedsSchema, validateFeeds } from "./features/feeds/config.ts";
import { feedRoutes } from "./features/feeds/routes.ts";
import { postRoutes, postsSchema } from "./features/posts/index.ts";
import { reactionRoutes, reactionsSchema } from "./features/reactions/index.ts";
import { reportRoutes, reportsSchema } from "./features/reports/index.ts";
import { createS3Storage } from "./core/storage.ts";
import { uploadRoutes } from "./features/uploads/routes.ts";
import { healthRoutes } from "./features/health/index.ts";
import { uploadsSchema, validateUploads } from "./features/uploads/config.ts";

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
  adminToken?: string;
}

export function buildApp(settings: Settings, pool: Pool, secrets: AppSecrets) {
  const app = createServer({ ...settings.server, log_level: settings.log.level });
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

    if (settings.uploads.enabled) {
      const need = (name: string) => {
        const value = process.env[name];
        if (!value) throw new Error(`${name} must be set when uploads are enabled`);
        return value;
      };
      const workerToken = need("WORKER_TOKEN");
      if (workerToken.length < 32) throw new Error("WORKER_TOKEN must be at least 32 characters");
      const storage = createS3Storage({
        bucketUrl: need("S3_BUCKET_URL"), region: need("S3_REGION"),
        accessKeyId: need("S3_ACCESS_KEY_ID"), secretAccessKey: need("S3_SECRET_ACCESS_KEY"),
      });
      uploadRoutes(app, {
        pool, identity, storage, workerToken, maxBytes: settings.uploads.max_file_size_mb * 1024 * 1024,
        perHour: settings.uploads.per_hour, maxClients: settings.security.max_tracked_clients,
      });
    }

    // Social features need an identity, so they live inside this block. Each has its own switch.
    const shared = { pool, identity, max_tracked_clients: settings.security.max_tracked_clients };
    const { posts, comments, reactions, reports, feeds } = settings;
    if (posts.enabled) {
      postRoutes(app, { ...shared, settings: posts });
      if (feeds.general_feed_enabled) feedRoutes(app, { pool, identity, posts, comments });
      if (comments.enabled) commentRoutes(app, { ...shared, settings: comments });
      if (reactions.enabled) reactionRoutes(app, { ...shared, settings: reactions });
      if (reports.enabled) reportRoutes(app, { ...shared, settings: reports, adminToken: secrets.adminToken });
    }
  }
  return app;
}
