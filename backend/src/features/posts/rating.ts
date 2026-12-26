import type { FastifyRequest } from "fastify";
import type { Rating } from "./repository.ts";

/** The visitor's own statement that they are 18+ and want sensitive content. Not age verification. */
export const optedIn = (request: FastifyRequest) => request.headers["x-nsfw-ok"] === "1";

/** Which ratings this request may reach by id. Feeds always ask for exactly one. */
export const allowedRatings = (request: FastifyRequest, nsfwEnabled: boolean): Rating[] =>
  nsfwEnabled && optedIn(request) ? ["general", "nsfw"] : ["general"];
