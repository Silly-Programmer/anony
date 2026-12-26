// Scores your own lawful test images, to choose adult_above and block_above.
// Usage: npm run calibrate -- <folder>
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { loadClassifier } from "../src/classifier.ts";
import { loadConfig } from "../src/config.ts";
import { processImage } from "../src/image.ts";

const folder = resolve(process.env.INIT_CWD ?? ".", process.argv[2] ?? "testset");
const classifier = await loadClassifier(loadConfig(process.env).model);

console.log("explicit  adult   file");
for (const name of await readdir(folder, { recursive: true })) {
  try {
    const { clean } = await processImage(await readFile(join(folder, name)));
    const { explicit, adult } = await classifier.score(clean);
    console.log(`${explicit.toFixed(3)}     ${adult.toFixed(3)}   ${name}`);
  } catch {
    // Folders and files that are not images.
  }
}
