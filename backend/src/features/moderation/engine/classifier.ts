import { createRequire } from "node:module";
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

/** NSFWJS on the CPU, in plain JavaScript. The model files come with the npm package. */
export async function loadClassifier(model: string): Promise<Classifier> {
  // Loaded here so that everything else can be tested without the libraries.
  const require = createRequire(import.meta.url);
  const tf: any = require("@tensorflow/tfjs");
  const nsfwjs: any = require("nsfwjs");
  tf.enableProdMode();
  const net = await nsfwjs.load(model, model === "MobileNetV2Mid" ? { type: "graph" } : undefined);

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
