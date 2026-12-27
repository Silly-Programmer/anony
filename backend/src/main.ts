import { buildApp, loadSettings, loadUploadSecrets } from "./app.ts";
import { parseEnvironment } from "./core/config.ts";
import { createPool, migrate } from "./core/database.ts";
import { loadSecurity } from "./core/security.ts";
import { loadIdentitySecrets } from "./features/anonymous_identity/index.ts";
import { createThreadedClassifier } from "./features/moderation/index.ts";

const environment = parseEnvironment(process.env.APP_ENV);
const settings = loadSettings(environment, process.env);
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL must be set in the .env file (your Neon connection string)");
const command = process.argv[2];

if (command === "migrate") {
  await migrate(url);
  console.log("database migrations are up to date");
} else if (command !== undefined) {
  throw new Error(`unknown command '${command}' (expected 'migrate' or nothing)`);
} else {
  // Checked before anything starts, so a missing secret fails loudly. "migrate" needs none.
  const secrets = {
    alertWebhookUrl: process.env.ALERT_WEBHOOK_URL || undefined,
    security: loadSecurity(settings.security, environment, process.env),
    identity: loadIdentitySecrets(environment, process.env),
    uploads: loadUploadSecrets(settings, process.env),
  };
  if (settings.database.migrate_on_start) await migrate(url);
  const pool = createPool(url, settings.database);
  const { moderation } = settings;
  const classifier = secrets.uploads && moderation.enabled
    ? createThreadedClassifier(moderation.model, moderation.job_timeout_seconds)
    : undefined;
  const app = buildApp(settings, pool, secrets, classifier);
  await app.listen({ host: settings.server.host, port: settings.server.port });
  // The port is already open, so the host sees a live service while the model loads.
  // If loading fails, images stay unpublished and the reason is logged.
  void Promise.resolve(classifier?.warm())
    .then(() => classifier && app.log.info({ memory_mb: Math.round(process.memoryUsage().rss / 1048576) }, "image model ready"))
    .catch((error) => app.log.error({ err: error }, "image model failed to load"))
    .finally(() => app.engine?.start());
  // Catches anything missed, such as rows you changed by hand: at startup, then hourly.
  void app.cleanUp();
  setInterval(() => void app.cleanUp(), 3_600_000).unref();

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, async () => {
      app.log.info("shutting down");
      await app.close();
      await pool.end();
    });
  }
}
