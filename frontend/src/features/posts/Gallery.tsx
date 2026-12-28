"use client";

import { useState } from "react";
import { ImageViewer } from "./ImageViewer";
import type { PostImage } from "./types";

/** Sensitive images stay blurred until asked for. */
export function Gallery({ images, sensitive }: { images: PostImage[]; sensitive: boolean }) {
  const [shown, setShown] = useState(!sensitive);
  const [open, setOpen] = useState<number | null>(null);
  const [revealed, setRevealed] = useState<string[]>([]);
  if (!images.length) return null;
  // On a sensitive post the one cover already hides everything, so there is no second spoiler tap.
  const covered = (image: PostImage) => !sensitive && image.spoiler && !revealed.includes(image.id);
  // Spoilers that are still covered are left out of the viewer.
  const viewable = images.filter((image) => !covered(image));

  return (
    <div className="relative mt-3">
      <div className={`grid gap-1 overflow-hidden rounded-xl border border-line ${images.length > 1 ? "grid-cols-2" : ""}`}>
        {images.map((image, index) => {
          const spoiler = covered(image);
          return (
            <button key={image.id} type="button" disabled={!shown} aria-label={spoiler ? `Show spoiler image ${index + 1}` : `Open image ${index + 1}`}
              onClick={() => {
                if (spoiler) return setRevealed([...revealed, image.id]);
                setOpen(viewable.indexOf(image));
              }}
              // With three images the first takes the full width, so there is no empty corner.
              className={`relative min-w-0 overflow-hidden bg-surface disabled:cursor-default ${spoiler ? "cursor-pointer" : "cursor-zoom-in"} ${images.length === 3 && index === 0 ? "col-span-2" : ""}`}>
              <img src={images.length > 1 ? image.thumbnail_url : image.url} alt={spoiler ? "Hidden spoiler" : `Attached image ${index + 1}`} loading="lazy" referrerPolicy="no-referrer"
                width={image.width ?? undefined} height={image.height ?? undefined}
                className={`w-full object-cover ${images.length === 1 ? "h-auto max-h-[min(32rem,70svh)]" : images.length === 3 && index === 0 ? "aspect-video" : "aspect-square"} ${shown && !spoiler ? "" : "scale-110 blur-2xl"}`} />
              {shown && spoiler && (
                <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/70 px-3 py-1 text-sm font-bold text-white">Spoiler</span>
              )}
            </button>
          );
        })}
      </div>
      {!shown && (
        <button type="button" onClick={() => setShown(true)} className="button absolute top-1/2 left-1/2 w-max max-w-[90%] -translate-x-1/2 -translate-y-1/2">
          Show sensitive image
        </button>
      )}
      <ImageViewer images={viewable} index={open} onIndex={setOpen} />
    </div>
  );
}
