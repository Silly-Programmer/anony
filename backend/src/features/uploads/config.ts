import { z } from "zod";
import type { Environment } from "../../core/config.ts";

export const uploadsSchema = z.strictObject({ enabled: z.boolean() });

/** Launch gate: public uploads need known-abuse hash matching, which is not built yet. */
export function validateUploads(config: z.infer<typeof uploadsSchema>, environment: Environment): void {
  if (environment === "production" && config.enabled) {
    throw new Error("uploads.enabled cannot be true in production until hash matching exists");
  }
}
