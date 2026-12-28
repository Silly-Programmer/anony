import { z } from "zod";
import type { Environment } from "../../core/config.ts";

export const feedsSchema = z.strictObject({
  general_feed_enabled: z.boolean(),
  nsfw_feed_enabled: z.boolean(),
});

/** The 18+ feed needs automatic moderation in production, so an unmoderated explicit image cannot land in it. */
export function validateFeeds(
  config: z.infer<typeof feedsSchema>,
  environment: Environment,
  site: { moderation: boolean },
): void {
  if (environment !== "production") return;
  if (config.nsfw_feed_enabled && !site.moderation) {
    throw new Error("production nsfw_feed_enabled needs moderation.enabled = true");
  }
}
