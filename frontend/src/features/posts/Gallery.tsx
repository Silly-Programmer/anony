"use client";

import { useRef, useState } from "react";
import type { PostImage } from "./types";

/** Sensitive images stay blurred until asked for. */
export function Gallery({ images, sensitive }: { images: PostImage[]; sensitive: boolean }) {
  const [shown, setShown] = useState(!sensitive);
  const [open, setOpen] = useState<PostImage | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  if (!images.length) return null;

  return (
    <div className="relative mt-3">
      <div className={`grid gap-1 overflow-hidden rounded-xl border border-line ${images.length > 1 ? "grid-cols-2" : ""}`}>
        {images.map((image, index) => (
          <button key={image.id} type="button" disabled={!shown} aria-label={`Open image ${index + 1}`}
            onClick={() => { setOpen(image); dialog.current?.showModal(); }}
            // With three images the first takes the full width, so there is no empty corner.
            className={`min-w-0 cursor-zoom-in overflow-hidden bg-surface disabled:cursor-default ${images.length === 3 && index === 0 ? "col-span-2" : ""}`}>
            <img src={images.length > 1 ? image.thumbnail_url : image.url} alt={`Attached image ${index + 1}`} loading="lazy" referrerPolicy="no-referrer"
              width={image.width ?? undefined} height={image.height ?? undefined}
              className={`w-full object-cover ${images.length === 1 ? "h-auto max-h-[min(32rem,70svh)]" : images.length === 3 && index === 0 ? "aspect-video" : "aspect-square"} ${shown ? "" : "scale-110 blur-2xl"}`} />
          </button>
        ))}
      </div>
      {!shown && (
        <button type="button" onClick={() => setShown(true)} className="button absolute top-1/2 left-1/2 w-max max-w-[90%] -translate-x-1/2 -translate-y-1/2">
          Show sensitive image
        </button>
      )}
      <dialog ref={dialog} onClose={() => setOpen(null)} onClick={() => dialog.current?.close()} aria-label="Image"
        className="m-auto max-h-[95vh] max-w-[95vw] cursor-zoom-out bg-transparent p-0 backdrop:bg-black/85">
        {open && <img src={open.url} alt="Full size" referrerPolicy="no-referrer" className="max-h-[95vh] max-w-[95vw]" />}
      </dialog>
    </div>
  );
}
