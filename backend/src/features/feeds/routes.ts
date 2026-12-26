// Read side: combines posts, comments and likes. Contains no SQL of its own.
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { idParam, notFound, parse } from "../../core/input.ts";
import type { Identity } from "../anonymous_identity/index.ts";
import * as comments from "../comments/index.ts";
import * as posts from "../posts/index.ts";
import { likedIds } from "../reactions/index.ts";
import { decodeCursor, encodeCursor } from "./service.ts";

const query = z.object({ sort: z.enum(["latest", "popular"]).default("latest"), cursor: z.string().max(200).optional() });

export function feedRoutes(
  app: FastifyInstance,
  deps: { pool: Pool; identity: Identity; posts: posts.PostsSettings; comments: comments.CommentsSettings },
): void {
  const { pool, identity } = deps;
  const size = deps.posts.page_size;

  app.get("/api/v1/posts", async (request, reply) => {
    const { sort, cursor } = parse(query, request.query);
    const visitor = await identity.identify(request, reply);
    const rows =
      sort === "popular"
        ? await posts.popular(pool, "general", size, deps.posts.popular_window_hours)
        : // One extra row tells us whether there is a next page.
          await posts.latest(pool, "general", size + 1, cursor ? decodeCursor(cursor) : undefined);
    const page = rows.slice(0, size);
    const liked = await likedIds(pool, "post", visitor?.id, page.map((row) => row.id));
    return {
      posts: page.map((row) => posts.postView(row, visitor, liked)),
      next_cursor: rows.length > size ? encodeCursor(page.at(-1)!) : null,
      max_text_length: deps.posts.max_text_length,
    };
  });

  app.get("/api/v1/posts/:id", async (request, reply) => {
    const id = idParam(request.params);
    const visitor = await identity.identify(request, reply);
    const post = await posts.find(pool, "general", id);
    if (!post) throw notFound();
    const thread = deps.comments.enabled ? await comments.thread(pool, id) : [];
    const liked = await likedIds(pool, "post", visitor?.id, [id]);
    const likedComments = await likedIds(pool, "comment", visitor?.id, thread.map((row) => row.id));
    return {
      post: posts.postView(post, visitor, liked),
      comments: thread.map((row) => comments.commentView(row, visitor, likedComments)),
      replies_enabled: deps.comments.enabled,
      max_text_length: deps.comments.max_text_length,
      max_depth: deps.comments.max_depth,
    };
  });
}
