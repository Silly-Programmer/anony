import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { codeAt, createAdmin, stepAt } from "../src/features/admin_auth/index.ts";

export const PASSWORD = "correct horse battery";

/** Creates a fresh admin and signs in, returning the session cookie. */
export async function adminCookie(app: FastifyInstance, pool: Pool): Promise<string> {
  const { secret } = await createAdmin(pool, "tester", PASSWORD);
  const response = await app.inject({
    method: "POST", url: "/api/v1/admin/session",
    headers: { origin: "http://localhost:3000", "x-anon-request": "1" },
    payload: { username: "tester", password: PASSWORD, code: codeAt(decode(secret), stepAt()) },
  });
  if (response.statusCode !== 200) throw new Error(`sign in failed: ${response.body}`);
  return String(response.headers["set-cookie"]).split(";")[0]!;
}

export function decode(text: string): Buffer {
  const bits = [...text].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
}
