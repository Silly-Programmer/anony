// Runs the API, the moderation worker and the website together. Ctrl+C stops all three.
import { spawn } from "node:child_process";

const parts = [["api", "backend", "dev"], ["worker", "moderation-engine", "start"], ["web", "frontend", "dev"]];
const children = parts.map(([name, folder, script]) => {
  const child = spawn(`npm run ${script}`, { cwd: folder, shell: true, stdio: ["ignore", "pipe", "pipe"] });
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (data) => {
      for (const line of data.toString().split("\n").filter(Boolean)) console.log(`[${name}] ${line}`);
    });
  }
  child.on("exit", (code) => console.log(`[${name}] stopped (${code ?? "signal"})`));
  return child;
});
process.on("SIGINT", () => {
  for (const child of children) child.kill("SIGINT");
  setTimeout(() => process.exit(0), 500);
});
