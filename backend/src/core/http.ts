import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { AppError, errorBody } from "./errors.ts";

export interface HttpOptions {
  request_timeout_seconds: number;
  max_body_bytes: number;
  log_level: string;
}

export function createServer(options: HttpOptions): FastifyInstance {
  const app = Fastify({
    bodyLimit: options.max_body_bytes,
    // How long a client may take to send a request. Handlers rely on database timeouts.
    requestTimeout: options.request_timeout_seconds * 1000,
    genReqId: () => randomUUID(),
    logger: {
      level: options.log_level,
      serializers: {
        // Path only: query strings and headers can carry private values. No IP address.
        req: (request) => ({ method: request.method, path: request.url.split("?")[0] }),
      },
    },
  });

  app.addHook("onRequest", async (request, reply) => {
    reply.header("x-request-id", request.id);
    reply.header("x-content-type-options", "nosniff");
    reply.header("cache-control", "no-store");
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send(errorBody("not_found", "The requested resource does not exist.")),
  );

  app.setErrorHandler((error: Error & { statusCode?: number }, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.status).send(errorBody(error.code, error.message));
    }
    const status = error.statusCode ?? 500;
    if (status === 413) return reply.code(413).send(errorBody("too_large", "The request is too large."));
    if (status < 500) return reply.code(status).send(errorBody("bad_request", "The request is not valid."));
    request.log.error({ err: error }, "internal error");
    return reply.code(500).send(errorBody("internal", "Something went wrong."));
  });

  return app;
}
