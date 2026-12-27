"use client";

import { useEffect, useState } from "react";

/** Shows a short message from anywhere. */
export function notify(text: string, tone: "info" | "error" = "info") {
  window.dispatchEvent(new CustomEvent("notify", { detail: { text, tone } }));
}

interface Message {
  id: number;
  text: string;
  tone: "info" | "error";
}

export function Toaster() {
  const [messages, setMessages] = useState<Message[]>([]);
  useEffect(() => {
    let next = 0;
    const show = (event: Event) => {
      const message = { id: ++next, ...(event as CustomEvent<Omit<Message, "id">>).detail };
      setMessages((old) => [...old.slice(-2), message]);
      setTimeout(() => setMessages((old) => old.filter((m) => m.id !== message.id)), message.tone === "error" ? 7000 : 3000);
    };
    window.addEventListener("notify", show);
    return () => window.removeEventListener("notify", show);
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
      {messages.map((m) => (
        <p key={m.id} className={`max-w-sm rounded-xl border bg-surface px-4 py-2 text-sm shadow-lg ${m.tone === "error" ? "border-danger text-danger" : "border-line"}`}>{m.text}</p>
      ))}
    </div>
  );
}
