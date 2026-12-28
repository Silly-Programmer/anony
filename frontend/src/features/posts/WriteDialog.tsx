"use client";

import { useEffect, useRef, useState } from "react";
import { cachedGet, errorText } from "@/shared/api-client";
import { notify } from "@/shared/ui/toast";
import { PostComposer } from "./PostComposer";
import type { FeedConfig } from "./types";

/** "Write a post" from any page. Opened by a "compose" event. */
export function WriteDialog() {
  const [config, setConfig] = useState<FeedConfig | null>(null);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const open = () =>
      void cachedGet<FeedConfig>("/v1/feeds/config").then(
        (value) => {
          setConfig(value);
          requestAnimationFrame(() => ref.current?.showModal());
        },
        (error) => notify(errorText(error), "error"),
      );
    window.addEventListener("compose", open);
    return () => window.removeEventListener("compose", open);
  }, []);

  if (!config) return null;
  return (
    <dialog ref={ref} onClose={() => setConfig(null)} aria-label="Write a post"
      className="m-auto w-[min(36rem,calc(100%-1rem))] rounded-2xl border border-line bg-bg p-3 text-text backdrop:bg-black/60">
      <div className="mb-2 flex justify-end">
        <button className="button-quiet" onClick={() => ref.current?.close()}>Close</button>
      </div>
      <PostComposer config={config} rating="general" draft="post:general" autoFocus
        onPosted={(post) => {
          window.dispatchEvent(new CustomEvent("posted", { detail: post }));
          ref.current?.close();
        }} />
    </dialog>
  );
}
