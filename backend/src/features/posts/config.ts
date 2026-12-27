import { z } from "zod";

export const postsSchema = z.strictObject({
  enabled: z.boolean(),
  max_text_length: z.number().int().min(1).max(10000),
  per_10_minutes: z.number().int().positive(),
  per_address_per_10_minutes: z.number().int().positive(),
  page_size: z.number().int().min(1).max(100),
  popular_window_hours: z.number().int().positive(),
});
export type PostsSettings = z.infer<typeof postsSchema>;
