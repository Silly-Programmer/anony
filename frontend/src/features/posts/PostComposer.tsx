"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CancelError, Composer } from "@/features/composer/Composer";
import { AddImages, Previews, useImages } from "@/features/uploads/ImagePicker";
import { apiSend, isOptedIn } from "@/shared/api-client";
import { notify } from "@/shared/ui/toast";
import type { FeedConfig, Post } from "./types";

export function PostComposer(props: {
  config: FeedConfig;
  rating: "general" | "nsfw";
  autoFocus?: boolean;
  draft?: string;
  onPosted: (post: Post) => void;
}) {
  const [sensitive, setSensitive] = useState(false);
  const [movedAway, setMovedAway] = useState(false);
  const { config } = props;
  const images = useImages(config.images);
  const canMark = props.rating === "general" && config.nsfw_enabled && isOptedIn();
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<{ body: string; rating: "general" | "nsfw"; resolve: () => void; reject: (e: Error) => void } | null>(null);
  const choice = useRef<"publish" | "cancel" | null>(null);

  async function publish(body: string, rating: "general" | "nsfw") {
    const media_ids = images.ids;
    const post = await apiSend<Post>("POST", "/v1/posts", { body, rating, media_ids, spoiler_ids: images.spoilerIds });
    images.clear();
    notify("Posted");
    setSensitive(false);
    setMovedAway(rating !== props.rating);
    if (rating === props.rating) props.onPosted(post);
  }

  return (
    <>
      <Composer
        autoFocus={props.autoFocus}
        label={props.rating === "nsfw" ? "Write a sensitive post" : "What do you want to say?"}
        action="Post"
        maxLength={config.max_text_length}
        draft={props.draft ?? `post:${props.rating}`}
        canSendEmpty={images.items.length > 0}
        waiting={!images.ready}
        onFiles={config.images ? images.add : undefined}
        attachments={<Previews images={images} />}
        options={
          <>
            {config.images && <AddImages images={images} />}
            {canMark && (
              <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
                <input type="checkbox" checked={sensitive} onChange={(event) => setSensitive(event.target.checked)} className="accent-accent" />
                Sensitive (18+)
              </label>
            )}
          </>
        }
        onSubmit={(body) =>
          new Promise<void>((resolve, reject) => {
            const rating = sensitive ? "nsfw" : props.rating;
            pending.current = { body, rating, resolve, reject };
            choice.current = null;
            dialog.current?.showModal();
          })
        }
      />
      <dialog
        ref={dialog}
        aria-label="Confirm post"
        onClose={() => {
          const current = pending.current;
          pending.current = null;
          if (!current) return;
          if (choice.current === "publish") {
            publish(current.body, current.rating).then(current.resolve, current.reject);
          } else {
            current.reject(new CancelError());
          }
        }}
        className="m-auto w-[min(28rem,calc(100%-1rem))] rounded-2xl border border-line bg-bg p-4 text-text backdrop:bg-black/60"
      >
        <p className="font-head text-lg font-bold">Post this?</p>
        <p className="mt-1 text-sm text-muted">
          {sensitive
            ? "This will appear in the 18+ section."
            : images.items.length > 0
              ? "Your images will be checked before others can see this post."
              : "Anyone can read it. You can delete it later from this browser."}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="button-quiet" onClick={() => { choice.current = "cancel"; dialog.current?.close(); }}>
            Cancel
          </button>
          <button type="button" className="button" onClick={() => { choice.current = "publish"; dialog.current?.close(); }}>
            Post
          </button>
        </div>
      </dialog>
      {movedAway && (
        <p role="status" className="mt-2 text-sm text-muted">
          Posted in the <Link href="/nsfw" className="text-accent underline">18+ section</Link>.
        </p>
      )}
    </>
  );
}
