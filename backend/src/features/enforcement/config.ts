import { z } from "zod";

export const enforcementSchema = z.strictObject({
  strike_expiry_days: z.number().int().positive(),
  /** Hours of pause for the 1st, 2nd, 3rd strike and so on. The last value repeats. 0 = warning only. */
  pause_hours: z.array(z.number().int().min(0)).min(1),
  preserve_days: z.number().int().min(0),
});
export type EnforcementSettings = z.infer<typeof enforcementSchema>;
