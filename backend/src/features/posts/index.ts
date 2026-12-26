// The only public interface of this feature.
export { postsSchema, type PostsSettings } from "./config.ts";
export { count, find, forModeration, latest, popular, remove, type Cursor, type PostRow, type Rating } from "./repository.ts";
export { postRoutes } from "./routes.ts";
export { postView } from "./service.ts";
