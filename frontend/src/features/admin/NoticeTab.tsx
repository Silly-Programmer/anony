"use client";

import { useEffect, useState } from "react";
import { apiGet, apiSend } from "@/shared/api-client";
import { big, Buttons, type TabProps } from "./shared";

export function NoticeTab({ act, busy, fail }: TabProps) {
  const [message, setMessage] = useState("");

  useEffect(() => {
    void apiGet<{ message: string }>("/v1/announcement").then((d) => setMessage(d.message), fail);
  }, [fail]);

  const save = (value: string, done: string, confirm: string) =>
    act(done, async () => {
      await apiSend("PUT", "/v1/admin/announcement", { message: value });
      setMessage(value);
      window.dispatchEvent(new Event("announcement"));
    }, confirm);

  return (
    <div className="space-y-3">
      <textarea value={message} maxLength={280} rows={3} onChange={(e) => setMessage(e.target.value)} aria-label="Site-wide notice"
        placeholder="Shown to everyone at the top of the site" className="w-full rounded-lg border border-line bg-surface p-3 text-base" />
      <Buttons>
        <button className={`button ${big}`} disabled={busy || !message.trim()} onClick={() => save(message.trim(), "Notice published", "Show this to everyone?")}>Publish</button>
        <button className={`button-quiet ${big}`} disabled={busy} onClick={() => save("", "Notice removed", "Take the notice down?")}>Remove notice</button>
      </Buttons>
    </div>
  );
}
