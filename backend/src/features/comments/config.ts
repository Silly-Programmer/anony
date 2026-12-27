import { z } from "zod";

export const commentsSchema = z.strictObject({
  enabled: z.boolean(),
  max_text_length: z.number().int().min(1).max(10000),
  max_depth: z.number().int().min(0).max(100),
  /** Bounds the size of a thread, which is read in one request. */
  max_per_post: z.number().int().positive().max(2000),
  per_10_minutes: z.number().int().positive(),
  per_address_per_10_minutes: z.number().int().positive(),
});
export type CommentsSettings = z.infer<typeof commentsSchema>;
