"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/shared/ui/Icon";
import { apiSend, errorText } from "@/shared/api-client";
import { notify } from "@/shared/ui/toast";
import { createLikeQueue } from "./likeQueue";

const queue = createLikeQueue({
  delayMs: 700,
  send: (path, liked, leaving) => apiSend(liked ? "PUT" : "DELETE", path, undefined, { keepalive: leaving }),
  // Feeds, the post page and the cache listen for this, so nothing needs reloading.
  show: (path, state) => {
    const [, , target, id] = path.split("/");
    window.dispatchEvent(new CustomEvent("like-changed", { detail: { target, id, ...state } }));
  },
  fail: (error) => notify(errorText(error), "error"),
});
if (typeof window !== "undefined") window.addEventListener("pagehide", queue.flushAll);

// The shared stream lives in api-client/live.ts, so Feed / PostPage / LikeButton
// all use one connection per tab. Here we only listen for like events.
import { subscribeLive } from "@/shared/api-client/live";
function watch(watcher: (update: { target: string; id: string; count: number }) => void) {
  return subscribeLive((event) => {
    if ("target" in event) watcher(event);
  });
}

export function LikeButton(props: { target: "posts" | "comments"; id: string; liked: boolean; count: number }) {
  const path = `/v1/${props.target}/${props.id}/like`;
  const [state, setState] = useState(() => queue.pending(path) ?? { liked: props.liked, count: props.count });

  // Follow newer values from the page, unless a tap is still waiting to be sent.
  useEffect(() => setState(queue.pending(path) ?? { liked: props.liked, count: props.count }), [path, props.liked, props.count]);
  useEffect(() => {
    const onLike = (event: Event) => {
      const detail = (event as CustomEvent<{ target: string; id: string; liked: boolean; count: number }>).detail;
      if (detail.target === props.target && detail.id === props.id) setState({ liked: detail.liked, count: detail.count });
    };
    window.addEventListener("like-changed", onLike);
    return () => window.removeEventListener("like-changed", onLike);
  }, [props.target, props.id]);

  // Likes made elsewhere. Only the total changes; whether you liked it is your own.
  useEffect(
    () =>
      watch((update) => {
        if (update.target !== props.target || update.id !== props.id || queue.pending(path) || update.count === state.count) return;
        window.dispatchEvent(new CustomEvent("like-changed", { detail: { ...update, liked: state.liked } }));
      }),
    [path, props.target, props.id, state.liked, state.count],
  );

  return (
    <button onClick={() => queue.toggle(path, state)} aria-pressed={state.liked} className="action aria-pressed:text-accent" aria-label={`Like: ${state.count}`}>
      <Icon name="like" filled={state.liked} />{state.count}
    </button>
  );
}
