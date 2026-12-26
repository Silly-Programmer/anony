import { buildApp, loadSettings } from "./app.ts";
import { parseEnvironment } from "./core/config.ts";
import { createPool, migrate } from "./core/database.ts";

const environment = parseEnvironment(process.env.APP_ENV);
const settings = loadSettings(environment, process.env);
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL must be set");
const migrationUrl = process.env.MIGRATION_DATABASE_URL || url;
const command = process.argv[2];

if (command === "migrate") {
  await migrate(migrationUrl);
  console.log("database migrations are up to date");
} else if (command !== undefined) {
  throw new Error(`unknown command '${command}' (expected 'migrate' or nothing)`);
} else {
  if (settings.database.migrate_on_start) await migrate(migrationUrl);
  const pool = createPool(url, settings.database);
  const app = buildApp(settings, pool);
  await app.listen({ host: settings.server.host, port: settings.server.port });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, async () => {
      app.log.info("shutting down");
      await app.close();
      await pool.end();
    });
  }
}
