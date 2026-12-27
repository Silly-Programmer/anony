"use client";

import { useRef, useState } from "react";
import { apiUploadProgress, errorText } from "@/shared/api-client";

export interface ImageLimits {
  max_count: number;
  max_bytes: number;
}

interface Item {
  url: string;
  file: File;
  progress: number;
  id?: string;
  error?: string;
  spoiler?: boolean;
}

const TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Uploads each image as soon as it is chosen. */
export function useImages(limits: ImageLimits | null) {
  const [items, setItems] = useState<Item[]>([]);
  const [message, setMessage] = useState("");
  const count = useRef(0);
  count.current = items.length;
  const patch = (url: string, change: Partial<Item>) => setItems((old) => old.map((i) => (i.url === url ? { ...i, ...change } : i)));

  async function send(url: string, file: File) {
    patch(url, { error: undefined, progress: 0 });
    try {
      const { id } = await apiUploadProgress<{ id: string }>("/v1/uploads", file, (progress) => patch(url, { progress }));
      patch(url, { id, progress: 1 });
    } catch (error) {
      patch(url, { error: errorText(error) });
    }
  }

  function add(chosen: File[]) {
    if (!limits || !chosen.length) return;
    const fits = chosen.filter((f) => TYPES.includes(f.type) && f.size <= limits.max_bytes);
    const room = fits.slice(0, limits.max_count - count.current);
    setMessage(
      fits.length < chosen.length ? `Use JPEG, PNG or WebP under ${Math.floor(limits.max_bytes / 1048576)} MB.`
      : room.length < fits.length ? `At most ${limits.max_count} images per post.`
      : "",
    );
    count.current += room.length;
    const added = room.map((file) => ({ file, url: URL.createObjectURL(file), progress: 0 }));
    setItems((old) => [...old, ...added]);
    for (const item of added) void send(item.url, item.file);
  }

  function remove(url: string) {
    URL.revokeObjectURL(url);
    setItems((old) => old.filter((i) => i.url !== url));
  }

  const clear = () => {
    items.forEach((i) => URL.revokeObjectURL(i.url));
    setItems([]);
    setMessage("");
  };

  return {
    items, message, add, remove, clear,
    toggleSpoiler: (item: Item) => patch(item.url, { spoiler: !item.spoiler }),
    spoilerIds: items.flatMap((i) => (i.id && i.spoiler ? [i.id] : [])),
    retry: (item: Item) => void send(item.url, item.file),
    ids: items.flatMap((i) => (i.id ? [i.id] : [])),
    ready: items.every((i) => i.id),
  };
}

type Images = ReturnType<typeof useImages>;

export function Previews({ images }: { images: Images }) {
  if (!images.items.length) return null;
  return (
    <ul className="mt-2 grid max-w-md grid-cols-4 gap-2">
      {images.items.map((item, index) => (
        <li key={item.url} className="relative min-w-0">
          <img src={item.url} alt={`Selected image ${index + 1}`} className={`aspect-square w-full rounded-md border object-cover ${item.spoiler ? "blur-sm" : ""} ${item.error ? "border-danger opacity-50" : "border-line"}`} />
          <button type="button" aria-label={`Remove image ${index + 1}`} onClick={() => images.remove(item.url)}
            className="absolute top-1 right-1 size-7 cursor-pointer rounded-full bg-black/70 text-lg leading-none text-white">×</button>
          <button type="button" aria-pressed={!!item.spoiler} aria-label={`Spoiler for image ${index + 1}`} onClick={() => images.toggleSpoiler(item)}
            className={`absolute top-1 left-1 cursor-pointer rounded px-1.5 py-1 text-xs text-white ${item.spoiler ? "bg-accent font-bold" : "bg-black/70"}`}>
            {item.spoiler ? "Spoiler ✓" : "Spoiler"}
          </button>
          {item.error ? (
            <button type="button" title={item.error} onClick={() => images.retry(item)} className="absolute inset-x-1 bottom-1 cursor-pointer rounded bg-black/70 py-1 text-xs text-white">Retry</button>
          ) : (
            !item.id && <progress aria-label={`Uploading image ${index + 1}`} value={item.progress} className="absolute inset-x-1 bottom-1 h-1.5 w-[calc(100%-0.5rem)]" />
          )}
        </li>
      ))}
    </ul>
  );
}

export function AddImages({ images }: { images: Images }) {
  return (
    <>
      <label className="button-quiet inline-flex items-center focus-within:outline-2 focus-within:outline-accent">
        Add images
        <input type="file" multiple accept={TYPES.join(",")} className="sr-only"
          onChange={(event) => { images.add([...(event.target.files ?? [])]); event.target.value = ""; }} />
      </label>
      {images.message && <span role="status" className="text-sm text-muted">{images.message}</span>}
    </>
  );
}
