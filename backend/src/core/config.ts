import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "smol-toml";
import { z } from "zod";

export type Environment = "development" | "testing" | "production";
type Table = Record<string, unknown>;

/** Unset means development. A typo is an error, never a silent fallback. */
export function parseEnvironment(value: string | undefined): Environment {
  if (value === undefined) return "development";
  if (value === "development" || value === "testing" || value === "production") return value;
  throw new Error(`unknown APP_ENV '${value}'`);
}

export const serverSchema = z.strictObject({
  host: z.string(),
  port: z.number().int().min(0).max(65535),
  request_timeout_seconds: z.number().int().positive(),
  max_body_bytes: z.number().int().positive(),
});

export const databaseSchema = z.strictObject({
  max_connections: z.number().int().positive(),
  acquire_timeout_seconds: z.number().int().positive(),
  query_timeout_seconds: z.number().int().positive(),
  migrate_on_start: z.boolean(),
});

export const logSchema = z.strictObject({
  level: z.enum(["error", "warn", "info", "debug", "silent"]),
});

function isTable(value: unknown): value is Table {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function merge(base: Table, extra: Table): Table {
  const result: Table = { ...base };
  for (const [key, value] of Object.entries(extra)) {
    const current = result[key];
    result[key] = isTable(current) && isTable(value) ? merge(current, value) : value;
  }
  return result;
}

function fromVariables(vars: NodeJS.ProcessEnv): Table {
  let result: Table = {};
  for (const [name, raw] of Object.entries(vars)) {
    const match = /^APP__([A-Z0-9_]+?)__([A-Z0-9_]+)$/.exec(name);
    if (!match || raw === undefined) continue;
    const value = raw === "true" ? true : raw === "false" ? false : /^-?\d+$/.test(raw) ? Number(raw) : raw;
    result = merge(result, { [match[1]!.toLowerCase()]: { [match[2]!.toLowerCase()]: value } });
  }
  return result;
}

/** default.toml, then <environment>.toml, then APP__SECTION__KEY variables. */
export function loadRaw(dir: string, environment: Environment, vars: NodeJS.ProcessEnv): Table {
  const read = (name: string) => parse(readFileSync(join(dir, `${name}.toml`), "utf8")) as Table;
  return merge(merge(read("default"), read(environment)), fromVariables(vars));
}
