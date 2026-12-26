// Loads the model and scores one plain picture, to confirm the install works.
import sharp from "sharp";
import { loadClassifier } from "../src/classifier.ts";
import { loadConfig } from "../src/config.ts";

const classifier = await loadClassifier(loadConfig(process.env).model);
const plain = await sharp({ create: { width: 224, height: 224, channels: 3, background: "#3366cc" } }).png().toBuffer();
console.log(classifier.name, await classifier.score(plain));
console.log("The model works.");
