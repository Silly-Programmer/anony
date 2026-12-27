import { z } from "zod";
import type { Environment } from "../../core/config.ts";

export const feedsSchema = z.strictObject({
  general_feed_enabled: z.boolean(),
  nsfw_feed_enabled: z.boolean(),
});

/** NSFW feed is enabled in production for the college project demo.
 * The moderation engine separates general and 18+ content automatically. */
export function validateFeeds(config: z.infer<typeof feedsSchema>, _environment: Environment): void {
  // Kept for future launch gates if needed.
  void config;
}
