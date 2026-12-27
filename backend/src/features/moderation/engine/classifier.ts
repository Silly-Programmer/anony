import { createRequire } from "node:module";
import { isExported, loadExported } from "./exported_model.ts";
import { toPixels } from "./image.ts";

export interface Scores {
  /** Sexual acts or nudity, drawn or photographed. */
  explicit: number;
  /** Explicit, plus suggestive pictures without nudity. */
  adult: number;
}

export interface Classifier {
  name: string;
  score(image: Buffer): Promise<Scores>;
  close?(): Promise<void>;
}

export function toScores(predictions: Array<{ className: string; probability: number }>): Scores {
  const of = (name: string) => {
    const found = predictions.find((p) => p.className === name);
    if (!found || !Number.isFinite(found.probability)) throw new Error(`the model returned no ${name} score`);
    return found.probability;
  };
  const explicit = Math.min(1, of("Porn") + of("Hentai"));
  return { explicit, adult: Math.min(1, explicit + of("Sexy")) };
}

/** Uses the exported files when the build made them, otherwise the npm package (local development). */
export async function loadClassifier(model: string): Promise<Classifier> {
  // Loaded here so that everything else can be tested without the libraries.
  const require = createRequire(import.meta.url);
  const tf: any = require("@tensorflow/tfjs");
  tf.enableProdMode();
  if (!isExported(model)) return fromPackage(tf, model);
  const classify = await loadExported(tf, model);
  return {
    name: `nsfwjs ${model}`,
    score: async (image) => toScores(await classify(new Uint8Array(await toPixels(image)))),
  };
}

// Only the chosen model is loaded. Importing all of "nsfwjs" also loads the large ones and runs a small server out of memory.
const MODELS: Record<string, [path: string, name: string]> = {
  MobileNetV2: ["nsfwjs/models/mobilenet_v2", "MobileNetV2Model"],
  MobileNetV2Mid: ["nsfwjs/models/mobilenet_v2_mid", "MobileNetV2MidModel"],
  InceptionV3: ["nsfwjs/models/inception_v3", "InceptionV3Model"],
};

/** NSFWJS on the CPU, in plain JavaScript. The model files come with the npm package. */
export async function loadPackaged(tf: any, model: string) {
  const require = createRequire(import.meta.url);
  const nsfwjs: any = require("nsfwjs/core");
  const chosen = MODELS[model];
  if (!chosen) throw new Error(`unknown moderation model '${model}'`);
  const definition = require(chosen[0])[chosen[1]];
  return nsfwjs.load(model, {
    modelDefinitions: [definition],
    ...(model === "MobileNetV2Mid" ? { type: "graph" } : {}),
  });
}

async function fromPackage(tf: any, model: string): Promise<Classifier> {
  const net = await loadPackaged(tf, model);
  return {
    name: `nsfwjs ${model}`,
    async score(image) {
      const tensor = tf.tensor3d(new Uint8Array(await toPixels(image)), [224, 224, 3], "int32");
      try {
        return toScores(await net.classify(tensor));
      } finally {
        tensor.dispose();
      }
    },
  };
}
