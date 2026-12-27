"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/shared/ui/Icon";
import { apiSend, errorText } from "@/shared/api-client";
import { notify } from "@/shared/ui/toast";

export function LikeButton(props: { target: "posts" | "comments"; id: string; liked: boolean; count: number }) {
  const [state, setState] = useState({ liked: props.liked, count: props.count });
  const [busy, setBusy] = useState(false);
  // Follow newer values from the feed, such as likes picked up by a refresh.
  useEffect(() => setState({ liked: props.liked, count: props.count }), [props.liked, props.count]);

  async function toggle() {
    const before = state;
    setBusy(true);
    // Shown at once, and undone if the server refuses.
    const after = { liked: !before.liked, count: Math.max(0, before.count + (before.liked ? -1 : 1)) };
    setState(after);
    try {
      await apiSend(before.liked ? "DELETE" : "PUT", `/v1/${props.target}/${props.id}/like`);
      window.dispatchEvent(new CustomEvent("like-changed", {
        detail: { target: props.target, id: props.id, ...after },
      }));
    } catch (error) {
      setState(before);
      notify(errorText(error), "error");
    }
    setBusy(false);
  }

  return (
    <>
      <button onClick={toggle} disabled={busy} aria-pressed={state.liked} className="action aria-pressed:text-accent" aria-label={`Like: ${state.count}`}>
        <Icon name="like" filled={state.liked} />{state.count}
      </button>
    </>
  );
}
