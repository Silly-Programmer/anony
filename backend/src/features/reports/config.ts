import { z } from "zod";

export const reportsSchema = z.strictObject({
  enabled: z.boolean(),
  per_hour: z.number().int().positive(),
  /** Distinct reporters needed before an urgent report hides content automatically. */
  hide_after: z.number().int().min(1).max(50),
});
export type ReportsSettings = z.infer<typeof reportsSchema>;
