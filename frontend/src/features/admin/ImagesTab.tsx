"use client";

import { useEffect, useState } from "react";
import { apiGet, apiSend, ApiError } from "@/shared/api-client";
import { Blurred } from "./PostImages";
import { big, Buttons, type TabProps } from "./shared";

interface HeldImage {
  id: string;
  url: string;
  viewable: boolean;
  score: number | null;
  post: { id: string; body: string; rating: string } | null;
}

export function ImagesTab({ act, busy, tick, fail }: TabProps) {
  const [images, setImages] = useState<HeldImage[] | null>(null);
  const [off, setOff] = useState(false);

  useEffect(() => {
    void apiGet<{ media: HeldImage[] }>("/v1/admin/media").then(
      (data) => setImages(data.media),
      // The route does not exist while uploads are switched off.
      (error) => (error instanceof ApiError && error.status === 404 ? setOff(true) : fail(error)),
    );
  }, [tick, fail]);

  if (off) return <p className="text-muted">Image uploads are switched off.</p>;
  if (!images) return <p role="status" className="text-muted">Loading images…</p>;
  if (!images.length) return <p className="text-muted">No images waiting.</p>;
  const send = (id: string, action: string) => () => apiSend("POST", `/v1/admin/media/${id}`, { action });

  return (
    <div className="space-y-3">
      {images.map((image) => (
        <article key={image.id} className="panel space-y-3">
          {image.viewable ? <Blurred url={image.url} /> : <p className="text-muted">This image could not be processed.</p>}
          <p className="text-sm text-muted">{image.post?.rating === "nsfw" ? "Sensitive section" : "General"} · score {image.score?.toFixed(3) ?? "none"}</p>
          {image.post?.body && <p className="whitespace-pre-wrap break-words">{image.post.body}</p>}
          <Buttons>
            <button className={`button ${big}`} disabled={busy || !image.viewable} onClick={() => act("Approved", send(image.id, "approve"))}>Approve</button>
            <button className={`button-quiet text-danger ${big}`} disabled={busy} onClick={() => act("Rejected", send(image.id, "reject"), "Reject and remove this post?")}>Reject post</button>
            <button className={`button-quiet text-danger ${big}`} disabled={busy} onClick={() => act("Rejected with a strike", send(image.id, "strike"), "Reject this post and give the author a strike?")}>Reject and strike</button>
          </Buttons>
        </article>
      ))}
    </div>
  );
}
