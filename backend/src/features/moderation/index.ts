// The only public interface of this feature.
export { moderationSchema, type ModerationSettings } from "./config.ts";
export type { Classifier } from "./engine/classifier.ts";
export { createEngine, type Engine } from "./engine/runner.ts";
export { createThreadedClassifier } from "./engine/threaded_classifier.ts";
export { decide, postStatusFor, verdictFor } from "./policy.ts";
export { moderationRoutes } from "./routes.ts";
export { createModeration, type Moderation } from "./service.ts";
