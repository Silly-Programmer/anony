// The model as two plain files, written once at build time (scripts/export-model.ts).
// Loading these keeps the server's memory low: nsfwjs and its text-encoded weights are never loaded.
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** backend/models/<name>/ */
export const modelDir = (model: string) => fileURLToPath(new URL(`../../../../models/${model}`, import.meta.url));
export const isExported = (model: string) => existsSync(join(modelDir(model), "model.json"));

/** The order of the model's five outputs, as defined by NSFWJS. */
const CLASSES = ["Drawing", "Hentai", "Neutral", "Porn", "Sexy"];

export async function saveModel(tf: any, net: any, model: string): Promise<void> {
  const dir = modelDir(model);
  await mkdir(dir, { recursive: true });
  await net.save(tf.io.withSaveHandler(async (saved: any) => {
    const parts: ArrayBuffer[] = Array.isArray(saved.weightData) ? saved.weightData : [saved.weightData];
    await writeFile(join(dir, "weights.bin"), Buffer.concat(parts.map((part) => Buffer.from(part))));
    await writeFile(join(dir, "model.json"), JSON.stringify({ modelTopology: saved.modelTopology, weightSpecs: saved.weightSpecs }));
    return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: "JSON" } };
  }));
}

/** Returns a function that takes 224 x 224 RGB values and gives one probability per class. */
export async function loadExported(tf: any, model: string) {
  const dir = modelDir(model);
  const { modelTopology, weightSpecs } = JSON.parse(await readFile(join(dir, "model.json"), "utf8"));
  const bytes = await readFile(join(dir, "weights.bin"));
  const weightData = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const net = await tf.loadLayersModel(tf.io.fromMemory({ modelTopology, weightSpecs, weightData }));

  return async (pixels: Uint8Array) => {
    const output = tf.tidy(() => net.predict(tf.tensor3d(pixels, [224, 224, 3], "int32").toFloat().div(255).expandDims(0)));
    try {
      const values = await output.data();
      return CLASSES.map((className, i) => ({ className, probability: values[i] as number }));
    } finally {
      output.dispose();
    }
  };
}
