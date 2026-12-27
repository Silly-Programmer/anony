import { createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import type { Environment } from "../../core/config.ts";

export const identitySchema = z.strictObject({
  enabled: z.boolean(),
  token_expiry_days: z.number().int().min(1).max(400), // browsers cap cookies at 400 days
  renew_after_hours: z.number().int().min(1).max(24),
  new_identities_per_ip_per_hour: z.number().int().positive(),
  ip_signal_retention_days: z.number().int().positive(),
});

export type IdentitySettings = z.infer<typeof identitySchema>;

export interface IdentitySecrets {
  token: string;
  /** Old token secret, still accepted while cookies move to the new one. */
  previousToken?: string;
  ipHash: string;
}

/** Production requires real secrets. Elsewhere a missing one is replaced by a temporary random one. */
export function loadIdentitySecrets(environment: Environment, vars: NodeJS.ProcessEnv): IdentitySecrets {
  const read = (name: string): string => {
    const value = vars[name] ?? "";
    if (value.length >= 32) return value;
    if (value) throw new Error(`${name} must be at least 32 characters`);
    if (environment === "production") throw new Error(`${name} must be set in production`);
    if (environment === "development") console.warn(`${name} is not set: identities will reset on restart`);
    return randomBytes(32).toString("hex");
  };
  const previous = vars.IDENTITY_SECRET_PREVIOUS;
  if (previous && previous.length < 32) throw new Error("IDENTITY_SECRET_PREVIOUS must be at least 32 characters");
  const token = read("IDENTITY_SECRET");
  // A separate key for address hashes, derived so there is only one secret to manage.
  const ipHash = createHmac("sha256", token).update("ip-hash").digest("hex");
  return { token, previousToken: previous || undefined, ipHash };
}
