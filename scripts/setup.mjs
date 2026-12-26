// Creates .env if needed and fills any empty secrets. Values you already set are never changed.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = fileURLToPath(new URL("../.env", import.meta.url));
const example = fileURLToPath(new URL("../.env.example", import.meta.url));
let text = readFileSync(existsSync(path) ? path : example, "utf8");

for (const name of ["WORKER_TOKEN", "ADMIN_TOKEN", "IDENTITY_SECRET", "IP_HASH_SECRET"]) {
  const line = new RegExp(`^${name}[ \\t]*=[ \\t]*(.*?)[ \\t]*\\r?$`, "m");
  const found = line.exec(text);
  if (found && found[1] && found[1] !== '""') continue;
  const entry = `${name}=${randomBytes(32).toString("hex")}`;
  text = found ? text.replace(line, entry) : `${text.trimEnd()}\n${entry}\n`;
  console.log(`generated ${name}`);
}
writeFileSync(path, text);
console.log(`.env is ready at ${path}\nNow fill in DATABASE_URL and the S3_ values if they are empty.`);
