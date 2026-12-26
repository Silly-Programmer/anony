import { z } from "zod";

export const reportsSchema = z.strictObject({ enabled: z.boolean(), per_hour: z.number().int().positive() });
export type ReportsSettings = z.infer<typeof reportsSchema>;
