import { z } from "zod";
import type { Environment } from "../../core/config.ts";

export const uploadsSchema = z.strictObject({
  enabled: z.boolean(),
  allow_in_production: z.boolean(),
  max_file_size_mb: z.number().int().min(1).max(10),
  max_images_per_post: z.number().int().min(1).max(8),
  per_hour: z.number().int().positive(),
  url_expiry_seconds: z.number().int().min(60).max(86400),
});
export type UploadsSettings = z.infer<typeof uploadsSchema>;

/**
 * Launch gate: known-abuse hash matching is not built yet, so production uploads need a deliberate
 * opt-in, and only with automatic moderation on and no 18+ feed for an explicit image to land in.
 */
export function validateUploads(
  config: UploadsSettings,
  environment: Environment,
  site: { moderation: boolean; nsfwFeed: boolean },
): void {
  if (environment !== "production" || !config.enabled) return;
  if (!config.allow_in_production) throw new Error("set uploads.allow_in_production = true to accept uploads in production");
  if (!site.moderation) throw new Error("production uploads need moderation.enabled = true");
  if (site.nsfwFeed) throw new Error("production uploads need feeds.nsfw_feed_enabled = false");
}
