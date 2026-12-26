import type { FastifyInstance } from "fastify";
import type { Identity, Visitor } from "./service.ts";

// The visitor id stays on the server; the browser only learns whether it has one.
const view = (visitor: Visitor | null) => ({
  identified: visitor !== null,
  expires_at: visitor?.expiresAt.toISOString() ?? null,
});

export function identityRoutes(app: FastifyInstance, identity: Identity): void {
  const path = "/api/v1/identity";
  app.get(path, async (request, reply) => view(await identity.identify(request, reply)));
  app.post(path, async (request, reply) => view(await identity.ensure(request, reply)));
  app.delete(path, async (request, reply) => {
    await identity.forget(request, reply);
    return view(null);
  });
}
