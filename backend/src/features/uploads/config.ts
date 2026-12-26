import { z } from "zod";
import type { Environment } from "../../core/config.ts";

export const uploadsSchema = z.strictObject({
  enabled: z.boolean(),
  max_file_size_mb: z.number().int().min(1).max(10),
  max_images_per_post: z.number().int().min(1).max(8),
  per_hour: z.number().int().positive(),
  url_expiry_seconds: z.number().int().min(60).max(86400),
});
export type UploadsSettings = z.infer<typeof uploadsSchema>;

/** Launch gate: public uploads need known-abuse hash matching, which is not built yet. */
export function validateUploads(config: UploadsSettings, environment: Environment): void {
  if (environment === "production" && config.enabled) {
    throw new Error("uploads.enabled cannot be true in production until hash matching exists");
  }
}
