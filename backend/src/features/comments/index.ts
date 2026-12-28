// The only public interface of this feature.
export { commentsSchema, type CommentsSettings } from "./config.ts";
export { countLikes, forModeration, remove, thread } from "./repository.ts";
export { commentRoutes } from "./routes.ts";
export { commentView } from "./service.ts";
export { restore, under } from "./repository.ts";
export { hide, unhide } from "./repository.ts";
export { likeCount } from "./repository.ts";
export { keep, recentIds } from "./repository.ts";
export { preserved } from "./repository.ts";
export { subtree, erase } from "./repository.ts";
