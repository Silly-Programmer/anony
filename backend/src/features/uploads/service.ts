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
  spoiler: boolean;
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
    spoiler: row.spoiler,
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
        await this.cleanUp();
      }
      return id;
    },

    async attach(client: PoolClient, ids: string[], ownerId: string, postId: string, spoilers: string[] = []): Promise<void> {
      if ((await repository.attach(client, ids, ownerId, postId, spoilers)) !== ids.length) {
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

    removeFiles,
    removeOriginal: (id: string) => storage.delete(keys.quarantine(id)),
    /** Erases every stored copy of images that were rejected, or whose post is gone. Safe to run twice. */
    async cleanUp(): Promise<void> {
      try {
        for (const id of await repository.removable(pool, 50)) {
          await removeFiles([id]);
          await repository.markFilesDeleted(pool, id);
        }
      } catch (error) {
        // Whatever is left is picked up by the next run.
        console.error(JSON.stringify({ level: "error", message: "image cleanup failed", error: String(error) }));
      }
    },

    /** For the moderation engine. */
    async readOriginal(id: string, signal: AbortSignal): Promise<Buffer> {
      const response = await fetch(storage.signedUrl("GET", keys.quarantine(id), 300), { signal });
      if (!response.ok) throw new Error(`storage download failed: ${response.status}`);
      const data = Buffer.from(await response.arrayBuffer());
      if (data.length > maxBytes) throw new Error("image is too large");
      return data;
    },
    async saveProcessed(id: string, clean: Buffer, thumbnail: Buffer): Promise<void> {
      await storage.put(keys.clean(id), clean, "image/webp");
      await storage.put(keys.thumbnail(id), thumbnail, "image/webp");
    },
  };
}
