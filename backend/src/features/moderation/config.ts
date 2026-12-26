import { z } from "zod";

export const moderationSchema = z
  .strictObject({
    enabled: z.boolean(),
    adult_above: z.number().min(0).max(1),
    block_above: z.number().min(0).max(1),
    nsfw_images_need_review: z.boolean(),
    max_attempts: z.number().int().min(1).max(10),
    lease_seconds: z.number().int().min(30).max(900),
    retry_delay_seconds: z.number().int().min(0),
    idle_sweep_minutes: z.number().int().positive(),
  });
export type ModerationSettings = z.infer<typeof moderationSchema>;
