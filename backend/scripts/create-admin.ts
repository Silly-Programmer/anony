// npm run admin:create -- <name>   (run again to reset a password or authenticator)
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import pg from "pg";
import { createAdmin } from "../src/features/admin_auth/index.ts";

const username = process.argv[2];
if (!username || !process.env.DATABASE_URL) throw new Error("Usage: npm run admin:create -- <name>, with DATABASE_URL set");
process.stdout.write("Password (at least 12 characters, not shown): ");
const muted = new Writable({ write: (_chunk, _encoding, done) => done() });
const lines = createInterface({ input: process.stdin, output: muted, terminal: true });
const password = await new Promise<string>((resolve) => lines.question("", resolve));
lines.close();
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const { secret, uri } = await createAdmin(pool, username, password).finally(() => pool.end());
console.log(`\nAdmin "${username}" saved.\nAdd this key to an authenticator app (shown once): ${secret}\n${uri}`);
