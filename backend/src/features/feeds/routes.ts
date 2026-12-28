// Read side: combines posts, comments, likes and images. Contains no SQL of its own.
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { AppError } from "../../core/errors.ts";
import { idParam, notFound, parse } from "../../core/input.ts";
import type { Identity } from "../anonymous_identity/index.ts";
import * as comments from "../comments/index.ts";
import * as posts from "../posts/index.ts";
import { likedIds } from "../reactions/index.ts";
import type { Uploads } from "../uploads/index.ts";
import { createCache, type Cache } from "../../core/cache.ts";
import { decodeCursor, encodeCursor } from "./service.ts";

// Shared across requests. One instance only, like the rate limiters.
const feedCache: Cache<unknown> = createCache(2000);

/** Called after a write that can change a feed: new post, delete, hide, remove. */
export function invalidateFeeds(): void {
  feedCache.deletePrefix("feed:");
  feedCache.deletePrefix("post:");
}

const query = z.object({
  sort: z.enum(["latest", "popular"]).default("latest"),
  rating: z.enum(["general", "nsfw"]).default("general"),
  cursor: z.string().max(200).optional(),
});

export function feedRoutes(
  app: FastifyInstance,
  deps: {
    pool: Pool; identity: Identity; posts: posts.PostsSettings; comments: comments.CommentsSettings;
    generalEnabled: boolean; nsfwEnabled: boolean; uploads?: Uploads;
  },
): void {
  const { pool, identity, uploads } = deps;
  const size = deps.posts.page_size;
  const imagesFor = async (ids: string[]) => (uploads ? uploads.forPosts(ids) : undefined);

  function checkGate(request: FastifyRequest, rating: posts.Rating): void {
    if (rating === "general" ? !deps.generalEnabled : !deps.nsfwEnabled) throw notFound();
    if (rating === "nsfw" && !posts.optedIn(request)) {
      throw new AppError(403, "age_gate", "Confirm that you are 18 or older to see sensitive posts.");
    }
  }

  app.get("/api/v1/feeds/config", async () => ({
    nsfw_enabled: deps.nsfwEnabled,
    max_text_length: deps.posts.max_text_length,
    popular_window_hours: deps.posts.popular_window_hours,
    images: uploads ? { max_count: uploads.maxImages, max_bytes: uploads.maxBytes } : null,
  }));

  app.get("/api/v1/posts", async (request, reply) => {
    const { sort, cursor, rating } = parse(query, request.query);
    checkGate(request, rating);
    const visitor = await identity.identify(request, reply);
    // Only the first page (no cursor) is cached: later pages are not hot.
    // The cached value is the finished response body, so a hit does no work at all.
    const cacheKind = !cursor && sort === "popular" ? "popular" : !cursor ? "latest" : null;
    const key = cacheKind ? "feed:" + rating + ":" + cacheKind : "";
    const hit = cacheKind ? feedCache.get(key) : undefined;
    if (hit) return hit;
    const rows =
      sort === "popular"
        ? await posts.popular(pool, rating, size, deps.posts.popular_window_hours)
        : await posts.latest(pool, rating, size + 1, cursor ? decodeCursor(cursor) : undefined);
    const page = rows.slice(0, size);
    // Your own posts that are still being checked, at the top of the first page.
    const own = visitor && sort === "latest" && !cursor ? await posts.waiting(pool, rating, visitor.id) : [];
    const shown = [...own, ...page];
    const liked = await likedIds(pool, "post", visitor?.id, page.map((row) => row.id));
    const images = await imagesFor(page.map((row) => row.id));
    const body = {
      posts: shown.map((row) => posts.postView(row, visitor, liked, images)),
      next_cursor: rows.length > size ? encodeCursor(page.at(-1)!) : null,
    };
    // Cache only for an anonymous reader: a signed-in reader has `mine` / `liked`.
    if (cacheKind && !visitor) feedCache.set(key, body, sort === "popular" ? 60_000 : 8_000);
    return body;
  });

  app.get("/api/v1/posts/:id", async (request, reply) => {
    const id = idParam(request.params);
    const visitor = await identity.identify(request, reply);
    const ratings = posts.allowedRatings(request, deps.nsfwEnabled);
    // Authors can always open their own post, including one the image check moved to 18+.
    const own = async () => {
      if (!visitor) return null;
      const any: posts.Rating[] = deps.nsfwEnabled ? ["general", "nsfw"] : ["general"];
      const published = await posts.find(pool, any, id);
      return published?.author_id === visitor.id ? published : posts.findWaiting(pool, any, visitor.id, id);
    };
    const postKey = "post:" + id;
    const post =
      (feedCache.get(postKey) as posts.PostRow | undefined) ??
      (await posts.find(pool, ratings, id)) ??
      (await own());
    // Only a public post is cached; an author's own pending/held copy is not.
    if (post && post.status === "published" && !feedCache.get(postKey)) feedCache.set(postKey, post, 5_000);
    if (!post) {
      feedCache.delete(postKey);
      // An existing sensitive post asks for the age check; anything else is simply not there.
      if (deps.nsfwEnabled && !posts.optedIn(request) && (await posts.find(pool, ["nsfw"], id))) checkGate(request, "nsfw");
      throw notFound();
    }
    const published = post.status === "published";
    const thread = published && deps.comments.enabled ? await comments.thread(pool, id) : [];
    const liked = await likedIds(pool, "post", visitor?.id, [id]);
    const likedComments = await likedIds(pool, "comment", visitor?.id, thread.map((row) => row.id));
    return {
      post: posts.postView(post, visitor, liked, published ? await imagesFor([id]) : undefined),
      comments: thread.map((row) => comments.commentView(row, visitor, likedComments, post.author_id)),
      replies_enabled: published && deps.comments.enabled,
      max_text_length: deps.comments.max_text_length,
      max_depth: deps.comments.max_depth,
    };
  });
}
