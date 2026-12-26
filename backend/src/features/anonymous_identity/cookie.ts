import type { FastifyReply, FastifyRequest } from "fastify";

export interface CookieOptions {
  /** True in production. Plain http on localhost cannot use Secure cookies in every browser. */
  secure: boolean;
}

// The __Host- prefix makes the browser refuse the cookie unless it is Secure and bound to this host.
const cookieName = (options: CookieOptions) => (options.secure ? "__Host-visitor" : "visitor");

export function readCookie(request: FastifyRequest, options: CookieOptions): string | undefined {
  const prefix = `${cookieName(options)}=`;
  const part = request.headers.cookie?.split(";").map((item) => item.trim()).find((item) => item.startsWith(prefix));
  return part?.slice(prefix.length);
}

/** maxAgeSeconds 0 removes the cookie. */
export function writeCookie(reply: FastifyReply, options: CookieOptions, value: string, maxAgeSeconds: number): void {
  const secure = options.secure ? "; Secure" : "";
  reply.header(
    "set-cookie",
    `${cookieName(options)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`,
  );
}
