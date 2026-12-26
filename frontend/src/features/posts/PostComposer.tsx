"use client";

import Link from "next/link";
import { useState } from "react";
import { AddImages, Previews, uploadImages } from "@/features/uploads/ImagePicker";
import { apiSend, isOptedIn } from "@/shared/api-client";
import { Composer } from "@/shared/ui/Composer";
import type { FeedConfig, Post } from "./types";

export function PostComposer(props: { config: FeedConfig; rating: "general" | "nsfw"; autoFocus?: boolean; onPosted: (post: Post) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [sensitive, setSensitive] = useState(false);
  const [movedAway, setMovedAway] = useState(false);
  const { config } = props;
  const canMark = props.rating === "general" && config.nsfw_enabled && isOptedIn();

  return (
    <>
    <Composer
      autoFocus={props.autoFocus}
      label={props.rating === "nsfw" ? "Write a sensitive post" : "What do you want to say?"}
      action="Post"
      maxLength={config.max_text_length}
      canSendEmpty={files.length > 0}
      attachments={<Previews files={files} onChange={setFiles} />}
      options={
        <>
          {config.images && <AddImages files={files} limits={config.images} onChange={setFiles} />}
          {canMark && (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={sensitive} onChange={(event) => setSensitive(event.target.checked)} className="accent-accent" />
              Sensitive (18+)
            </label>
          )}
        </>
      }
      onSubmit={async (body) => {
        const media_ids = await uploadImages(files);
        const rating = sensitive ? "nsfw" : props.rating;
        const post = await apiSend<Post>("POST", "/v1/posts", { body, rating, media_ids });
        setFiles([]);
        setSensitive(false);
        // A sensitive post written on the general page belongs in the other feed.
        setMovedAway(rating !== props.rating);
        if (rating === props.rating) props.onPosted(post);
      }}
    />
    {movedAway && <p role="status" className="mt-2 text-sm text-muted">Posted in the <Link href="/nsfw" className="text-accent underline">18+ section</Link>.</p>}
    </>
  );
}
