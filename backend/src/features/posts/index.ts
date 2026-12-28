// The only public interface of this feature.
export { postsSchema, type PostsSettings } from "./config.ts";
export { randomName } from "./names.ts";
export { allowedRatings, optedIn } from "./rating.ts";
export {
  count, find, findWaiting, forModeration, latest, lock, moveToSensitive, popular, remove, setStatus, waiting,
  type Cursor, type PostRow, type Rating, type Status,
} from "./repository.ts";
export { postRoutes, type ImageQueue } from "./routes.ts";
export { postView } from "./service.ts";
export { erasable, erase, restore } from "./repository.ts";
export { adjustReplies, hide, unhide } from "./repository.ts";
export { likeCount } from "./repository.ts";
export { countRecent, keep, recentIds } from "./repository.ts";
export { preserved } from "./repository.ts";
