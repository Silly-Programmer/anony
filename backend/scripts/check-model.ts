// Loads the model and scores one plain picture, to confirm the install works.
import sharp from "sharp";
import { loadClassifier } from "../src/features/moderation/engine/classifier.ts";
import { loadSettings } from "../src/app.ts";
import { parseEnvironment } from "../src/core/config.ts";

const classifier = await loadClassifier(loadSettings(parseEnvironment(process.env.APP_ENV), process.env).moderation.model);
const plain = await sharp({ create: { width: 224, height: 224, channels: 3, background: "#3366cc" } }).png().toBuffer();
console.log(classifier.name, await classifier.score(plain));
console.log("The model works.");
