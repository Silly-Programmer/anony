import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { AppError } from "../../core/errors.ts";
import type { ObjectStorage } from "../../core/storage.ts";
import type { UploadsSettings } from "./config.ts";
import { sniffImageType } from "./file_type.ts";
import { keys } from "./keys.ts";
import * as repository from "./repository.ts";

export interface ImageView {
  id: string;
  url: string;
  thumbnail_url: string;
  width: number | null;
  height: number | null;
}

export type Uploads = ReturnType<typeof createUploads>;

export function createUploads(pool: Pool, storage: ObjectStorage, settings: UploadsSettings) {
  const maxBytes = settings.max_file_size_mb * 1024 * 1024;
  let lastCleanup = 0;

  /** Short-lived links to the checked, metadata-free copies. */
  const view = (row: repository.MediaRow): ImageView => ({
    id: row.id,
    url: storage.signedUrl("GET", keys.clean(row.id), settings.url_expiry_seconds),
    thumbnail_url: storage.signedUrl("GET", keys.thumbnail(row.id), settings.url_expiry_seconds),
    width: row.width,
    height: row.height,
  });

  async function removeFiles(ids: string[]): Promise<void> {
    for (const id of ids) {
      for (const key of [keys.quarantine(id), keys.clean(id), keys.thumbnail(id)]) await storage.delete(key);
    }
  }

  return {
    maxBytes,
    maxImages: settings.max_images_per_post,
    view,

    /** Puts a new image in private quarantine. The declared type and name are ignored. */
    async store(ownerId: string, bytes: Buffer): Promise<string> {
      if (bytes.length === 0 || bytes.length > maxBytes) throw new AppError(413, "too_large", "That image is too large.");
      const type = sniffImageType(bytes);
      if (!type) throw new AppError(400, "bad_request", "Only JPEG, PNG and WebP images are accepted.");
      const id = randomUUID();
      await storage.put(keys.quarantine(id), bytes, type);
      await repository.insert(pool, id, ownerId, keys.quarantine(id), type, bytes.length);
      // Piggybacks on an upload, when the database is awake anyway.
      if (Date.now() - lastCleanup > 3_600_000) {
        lastCleanup = Date.now();
        await repository.takeAbandoned(pool).then(removeFiles).catch(() => {});
      }
      return id;
    },

    async attach(client: PoolClient, ids: string[], ownerId: string, postId: string): Promise<void> {
      if ((await repository.attach(client, ids, ownerId, postId)) !== ids.length) {
        throw new AppError(400, "bad_request", "An image is missing or was already used. Please add it again.");
      }
    },

    async forPosts(postIds: string[]): Promise<Map<string, ImageView[]>> {
      const images = new Map<string, ImageView[]>();
      if (!postIds.length) return images;
      for (const row of await repository.approvedFor(pool, postIds)) {
        images.set(row.post_id!, [...(images.get(row.post_id!) ?? []), view(row)]);
      }
      return images;
    },

    removeOriginal: (id: string) => storage.delete(keys.quarantine(id)),
    workerUrls(id: string) {
      const put = (key: string) => storage.signedUrl("PUT", key, 300, { "content-type": "image/webp" });
      return {
        download_url: storage.signedUrl("GET", keys.quarantine(id), 300),
        clean_url: put(keys.clean(id)),
        thumbnail_url: put(keys.thumbnail(id)),
      };
    },
  };
}
