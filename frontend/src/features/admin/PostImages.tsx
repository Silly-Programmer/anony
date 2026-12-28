"use client";

import { useState } from "react";
import { apiGet, errorText } from "@/shared/api-client";

interface Image {
  id: string;
  url: string;
  viewable: boolean;
}

/** An image that stays blurred until tapped. */
export function Blurred({ url }: { url: string }) {
  const [shown, setShown] = useState(false);
  return (
    <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Blur image" : "Show image"} className="block cursor-pointer overflow-hidden rounded-md">
      <img src={url} alt="Image under review" referrerPolicy="no-referrer" className={`max-h-96 ${shown ? "" : "blur-2xl"}`} />
    </button>
  );
}

/** Fetched only when asked, so long lists stay fast and the links are fresh. */
export function PostImages({ postId, count }: { postId: string; count: number }) {
  const [images, setImages] = useState<Image[] | null>(null);
  const [problem, setProblem] = useState("");

  const load = () => {
    setProblem("");
    void apiGet<{ images: Image[] }>(`/v1/admin/posts/${postId}/images`).then((d) => setImages(d.images), (error) => setProblem(errorText(error)));
  };

  if (!images) {
    return (
      <div>
        <button type="button" className="button-quiet min-h-11" onClick={load}>Load {count === 1 ? "image" : `${count} images`}</button>
        {problem && <p role="alert" className="text-sm text-danger">{problem}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">Tap an image to unblur it.</p>
      <div className="flex flex-wrap gap-2">
        {images.map((image) => (image.viewable ? <Blurred key={image.id} url={image.url} /> : <p key={image.id} className="text-sm text-muted">An image that could not be processed.</p>))}
      </div>
    </div>
  );
}
