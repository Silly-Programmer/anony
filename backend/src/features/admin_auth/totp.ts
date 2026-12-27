// RFC 6238 one-time codes (SHA-1, 6 digits, 30 seconds), as authenticator apps expect.
import { createHmac } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(bytes: Buffer): string {
  let bits = "";
  for (const byte of bytes) bits += byte.toString(2).padStart(8, "0");
  return (bits.match(/.{1,5}/g) ?? []).map((group) => ALPHABET[parseInt(group.padEnd(5, "0"), 2)]).join("");
}

export const stepAt = (time = Date.now()) => Math.floor(time / 30_000);

export function codeAt(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", secret).update(counter).digest();
  const offset = mac[mac.length - 1]! & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** The matching time step, allowing one step of clock drift either way. */
export function matchStep(secret: Buffer, code: string): number | null {
  const now = stepAt();
  return [now - 1, now, now + 1].find((step) => codeAt(secret, step) === code) ?? null;
}
