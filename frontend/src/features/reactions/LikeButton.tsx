"use client";

import { useState } from "react";
import { Icon } from "@/shared/ui/Icon";
import { apiSend, errorText } from "@/shared/api-client";

export function LikeButton(props: { target: "posts" | "comments"; id: string; liked: boolean; count: number }) {
  const [state, setState] = useState({ liked: props.liked, count: props.count });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function toggle() {
    setBusy(true);
    setProblem("");
    try {
      await apiSend(state.liked ? "DELETE" : "PUT", `/v1/${props.target}/${props.id}/like`);
      setState({ liked: !state.liked, count: Math.max(0, state.count + (state.liked ? -1 : 1)) });
    } catch (error) {
      setProblem(errorText(error));
    }
    setBusy(false);
  }

  return (
    <>
      <button onClick={toggle} disabled={busy} aria-pressed={state.liked} className="action aria-pressed:text-accent" aria-label={`Like: ${state.count}`}>
        <Icon name="like" filled={state.liked} />{state.count}
      </button>
      {problem && <span role="alert" className="text-sm text-danger">{problem}</span>}
    </>
  );
}
