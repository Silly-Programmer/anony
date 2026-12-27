"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/shared/ui/Icon";
import { apiSend, errorText } from "@/shared/api-client";
import { notify } from "@/shared/ui/toast";
import { createLikeQueue } from "./likeQueue";

const queue = createLikeQueue({
  delayMs: 700,
  // keepalive lets the request finish even if the page is being closed.
  send: (path, liked, leaving) =>
    apiSend(liked ? "PUT" : "DELETE", path, undefined, leaving ? (url, init) => fetch(url, { ...init, keepalive: true }) : fetch),
  // Feeds, the post page and the cache listen for this, so nothing needs reloading.
  show: (path, state) => {
    const [, , target, id] = path.split("/");
    window.dispatchEvent(new CustomEvent("like-changed", { detail: { target, id, ...state } }));
  },
  fail: (error) => notify(errorText(error), "error"),
});
if (typeof window !== "undefined") window.addEventListener("pagehide", queue.flushAll);

// One connection shared by all buttons, closed when none are on screen.
let stream: EventSource | null = null;
const watchers = new Set<(update: { target: string; id: string; count: number }) => void>();
function watch(watcher: (update: { target: string; id: string; count: number }) => void) {
  watchers.add(watcher);
  if (!stream) {
    stream = new EventSource("/api/v1/reactions/stream");
    stream.onmessage = (message) => {
      const update = JSON.parse(message.data);
      watchers.forEach((each) => each(update));
    };
  }
  return () => {
    watchers.delete(watcher);
    if (watchers.size === 0) {
      stream?.close();
      stream = null;
    }
  };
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
