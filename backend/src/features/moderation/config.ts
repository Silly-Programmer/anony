import { z } from "zod";

export const moderationSchema = z
  .strictObject({
    enabled: z.boolean(),
    // Ships inside nsfwjs: "MobileNetV2Mid" (more accurate) or "MobileNetV2" (smaller).
    model: z.enum(["MobileNetV2Mid", "MobileNetV2"]),
    job_timeout_seconds: z.number().int().min(5).max(600),
    adult_above: z.number().min(0).max(1),
    block_above: z.number().min(0).max(1),
    nsfw_images_need_review: z.boolean(),
    preserve_days: z.number().int().min(0),
    max_attempts: z.number().int().min(1).max(10),
    lease_seconds: z.number().int().min(30).max(900),
    retry_delay_seconds: z.number().int().min(0),
    idle_sweep_minutes: z.number().int().positive(),
  })
  .refine((c) => c.lease_seconds > c.job_timeout_seconds, "moderation.lease_seconds must be longer than job_timeout_seconds");
export type ModerationSettings = z.infer<typeof moderationSchema>;
