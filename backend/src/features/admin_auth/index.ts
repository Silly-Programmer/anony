// Temporary single-token admin access. Accounts, TOTP and an audit log arrive in Phase 6.
import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyRequest } from "fastify";
import { notFound } from "../../core/input.ts";

const digest = (value: string) => createHash("sha256").update(value).digest();

export function loadAdminToken(vars: NodeJS.ProcessEnv): string | undefined {
  const token = vars.ADMIN_TOKEN;
  if (token && token.length < 32) throw new Error("ADMIN_TOKEN must be at least 32 characters");
  return token || undefined;
}

/** Answers 404 to everyone else, so the admin area does not announce itself. */
export function requireAdmin(request: FastifyRequest, token: string): void {
  if (!timingSafeEqual(digest(request.headers.authorization ?? ""), digest(`Bearer ${token}`))) throw notFound();
}
