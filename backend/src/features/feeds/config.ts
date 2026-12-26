import { z } from "zod";
import type { Environment } from "../../core/config.ts";

export const feedsSchema = z.strictObject({
  general_feed_enabled: z.boolean(),
  nsfw_feed_enabled: z.boolean(),
});

/** Launch gate (SECURITY.md): operated from India, so production refuses an NSFW feed. */
export function validateFeeds(config: z.infer<typeof feedsSchema>, environment: Environment): void {
  if (environment === "production" && config.nsfw_feed_enabled) {
    throw new Error("feeds.nsfw_feed_enabled cannot be true in production (see SECURITY.md)");
  }
}
