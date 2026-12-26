// Wiring only: combines feature settings and routes. No business logic here.
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { z } from "zod";
import { databaseSchema, loadRaw, logSchema, serverSchema, type Environment } from "./core/config.ts";
import { createServer } from "./core/http.ts";
import { registerSecurity, securitySchema, type SecurityOptions } from "./core/security.ts";
import { createIdentity, identityRoutes, identitySchema, type IdentitySecrets } from "./features/anonymous_identity/index.ts";
import { feedsSchema, validateFeeds } from "./features/feeds/config.ts";
import { healthRoutes } from "./features/health/index.ts";
import { uploadsSchema, validateUploads } from "./features/uploads/config.ts";

const settingsSchema = z.strictObject({
  server: serverSchema,
  database: databaseSchema,
  log: logSchema,
  security: securitySchema,
  anonymous_identity: identitySchema,
  feeds: feedsSchema,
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
  }
  return app;
}
