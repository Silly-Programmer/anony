"use client";

import { useEffect, useRef, type TouchEvent } from "react";
import type { PostImage } from "./types";

const arrow = "absolute top-1/2 size-11 -translate-y-1/2 cursor-pointer rounded-full bg-black/70 text-2xl leading-none text-white";

/** Full screen view of a post's images: arrows, arrow keys, swipe, and the phone's own pinch zoom. */
export function ImageViewer({ images, index, onIndex }: { images: PostImage[]; index: number | null; onIndex: (i: number | null) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const open = index !== null;
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  const image = index === null ? null : images[index];
  const step = (by: number) => index !== null && onIndex((index + by + images.length) % images.length);

  function swipeEnd(event: TouchEvent) {
    const from = start.current;
    start.current = null;
    // While zoomed in, dragging moves around the picture instead of changing it.
    if (!from || (window.visualViewport?.scale ?? 1) > 1.01) return;
    const x = event.changedTouches[0]!.clientX - from.x;
    const y = event.changedTouches[0]!.clientY - from.y;
    if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.5) step(x < 0 ? 1 : -1);
  }

  return (
    <dialog ref={dialog} aria-label="Image viewer" onClose={() => onIndex(null)} onClick={() => onIndex(null)}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") step(1);
        if (event.key === "ArrowLeft") step(-1);
      }}
      onTouchStart={(event) => { start.current = event.touches.length === 1 ? { x: event.touches[0]!.clientX, y: event.touches[0]!.clientY } : null; }}
      onTouchEnd={swipeEnd}
      className="m-0 h-full max-h-none w-full max-w-none cursor-zoom-out bg-black/90 p-0 open:flex open:items-center open:justify-center">
      {image && <img src={image.url} alt={`Image ${index! + 1} of ${images.length}`} referrerPolicy="no-referrer" className="max-h-[95%] max-w-[95%] object-contain" />}
      <button type="button" aria-label="Close" className="absolute top-3 right-3 size-11 cursor-pointer rounded-full bg-black/70 text-2xl text-white">×</button>
      {images.length > 1 && image && (
        <>
          <button type="button" aria-label="Previous image" onClick={(event) => { event.stopPropagation(); step(-1); }} className={`${arrow} left-3`}>‹</button>
          <button type="button" aria-label="Next image" onClick={(event) => { event.stopPropagation(); step(1); }} className={`${arrow} right-3`}>›</button>
          <p aria-live="polite" className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-sm text-white">{index! + 1} / {images.length}</p>
        </>
      )}
    </dialog>
  );
}
