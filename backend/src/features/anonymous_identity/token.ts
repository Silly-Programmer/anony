// Visitor token: "v1.<256-bit random>.<HMAC>". The database stores only a hash of the random part.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { IdentitySecrets } from "./config.ts";

const FORMAT = /^v1\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/;

const sign = (random: string, secret: string) =>
  createHmac("sha256", secret).update(`v1.${random}`).digest("base64url");

const hash = (random: string) => createHash("sha256").update(random).digest();

export function createToken(secrets: IdentitySecrets): { token: string; hash: Buffer } {
  const random = randomBytes(32).toString("base64url");
  return { token: `v1.${random}.${sign(random, secrets.token)}`, hash: hash(random) };
}

/** Returns null for anything we did not sign, without needing the database. */
export function verifyToken(
  token: string,
  secrets: IdentitySecrets,
): { hash: Buffer; current: string; outdated: boolean } | null {
  const match = FORMAT.exec(token);
  if (!match) return null;
  const [, random, signature] = match as unknown as [string, string, string];
  const matches = (secret: string) => timingSafeEqual(Buffer.from(signature), Buffer.from(sign(random, secret)));

  const isCurrent = matches(secrets.token);
  if (!isCurrent && !(secrets.previousToken && matches(secrets.previousToken))) return null;
  return { hash: hash(random), current: `v1.${random}.${sign(random, secrets.token)}`, outdated: !isCurrent };
}

/** Keyed hash of an address key. Still personal data: keep it briefly. */
export const hashIp = (key: string, secrets: IdentitySecrets) =>
  createHmac("sha256", secrets.ipHash).update(key).digest();
