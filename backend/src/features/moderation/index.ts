// The only public interface of this feature.
export { moderationSchema, type ModerationSettings } from "./config.ts";
export { decide, postStatusFor, verdictFor } from "./policy.ts";
export { moderationRoutes } from "./routes.ts";
export { createModeration, type Moderation } from "./service.ts";
