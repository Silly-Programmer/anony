#!/usr/bin/env node
// fix-appeals-ref.mjs — removes the stale "appeals" query-param redirect from ReviewDesk.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const file = join(process.cwd(), "frontend/src/features/admin/ReviewDesk.tsx");
const src = readFileSync(file, "utf8");
const target = `  if (params.get("tab") === "appeals") setSection("appeals");\n`;
if (!src.includes(target)) {
    console.log("Already fixed (or line differs). Nothing to do.");
    process.exit(0);
}
writeFileSync(file, src.replace(target, ""));
console.log("patched", file);