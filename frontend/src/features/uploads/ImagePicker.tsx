"use client";

import { useEffect, useMemo, useState } from "react";
import { apiUpload } from "@/shared/api-client";

export interface ImageLimits {
  max_count: number;
  max_bytes: number;
}

/** Uploads the chosen files one by one and returns their ids, in order. */
export async function uploadImages(files: File[]): Promise<string[]> {
  const ids: string[] = [];
  for (const file of files) ids.push((await apiUpload<{ id: string }>("/v1/uploads", file)).id);
  return ids;
}

export function Previews({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const urls = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => urls.forEach((url) => URL.revokeObjectURL(url)), [urls]);
  if (!files.length) return null;
  return (
    <ul className="mt-2 grid max-w-md grid-cols-4 gap-2">
      {urls.map((url, index) => (
        <li key={url} className="relative min-w-0">
          <img src={url} alt={`Selected image ${index + 1}`} className="aspect-square w-full rounded-md border border-line object-cover" />
          <button type="button" aria-label={`Remove image ${index + 1}`} onClick={() => onChange(files.filter((_, i) => i !== index))}
            className="absolute top-1 right-1 size-7 cursor-pointer rounded-full bg-black/70 text-lg leading-none text-white">×</button>
        </li>
      ))}
    </ul>
  );
}

export function AddImages({ files, limits, onChange }: { files: File[]; limits: ImageLimits; onChange: (files: File[]) => void }) {
  const [message, setMessage] = useState("");

  function add(chosen: File[]) {
    const fits = chosen.filter((file) => file.size <= limits.max_bytes);
    const next = [...files, ...fits].slice(0, limits.max_count);
    setMessage(
      fits.length < chosen.length ? `Images must be under ${Math.floor(limits.max_bytes / 1048576)} MB.`
      : files.length + fits.length > limits.max_count ? `At most ${limits.max_count} images per post.`
      : "",
    );
    onChange(next);
  }

  return (
    <>
      <label className="button-quiet inline-flex items-center focus-within:outline-2 focus-within:outline-accent">
        Add images
        <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only"
          onChange={(event) => { add([...(event.target.files ?? [])]); event.target.value = ""; }} />
      </label>
      {message && <span role="status" className="text-sm text-muted">{message}</span>}
    </>
  );
}
