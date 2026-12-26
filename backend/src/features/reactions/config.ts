import { z } from "zod";

export const reactionsSchema = z.strictObject({ enabled: z.boolean(), per_minute: z.number().int().positive() });
export type ReactionsSettings = z.infer<typeof reactionsSchema>;
