// Run while building the server image: writes the model as plain files and checks the copy.
// Usage: node scripts/export-model.ts [model]
import { createRequire } from "node:module";
import { loadPackaged, toScores } from "../src/features/moderation/engine/classifier.ts";
import { loadExported, saveModel } from "../src/features/moderation/engine/exported_model.ts";

const model = process.argv[2] ?? "MobileNetV2";
if (model !== "MobileNetV2") throw new Error("only MobileNetV2 can be exported");
const tf: any = createRequire(import.meta.url)("@tensorflow/tfjs");
tf.enableProdMode();

const original = await loadPackaged(tf, model);
await saveModel(tf, original.model, model);
const copy = await loadExported(tf, model);

// The copy must answer exactly like the original, or the build fails: a wrong filter is worse than none.
for (let trial = 0; trial < 3; trial++) {
  const pixels = Uint8Array.from({ length: 224 * 224 * 3 }, (_, i) => (i * (trial * 37 + 11) + (i >> 8)) % 256);
  const tensor = tf.tensor3d(pixels, [224, 224, 3], "int32");
  const expected = toScores(await original.classify(tensor));
  const actual = toScores(await copy(pixels));
  tensor.dispose();
  if (Math.abs(expected.explicit - actual.explicit) > 0.001 || Math.abs(expected.adult - actual.adult) > 0.001) {
    throw new Error(`the exported model differs: ${JSON.stringify({ expected, actual })}`);
  }
}
console.log(`${model} exported and checked`);
