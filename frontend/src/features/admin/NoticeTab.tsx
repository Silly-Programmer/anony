"use client";

import { useEffect, useState } from "react";
import { apiGet, apiSend, forgetCached } from "@/shared/api-client";
import { Icon } from "@/shared/ui/Icon";
import { Badge, big, Buttons, card, field, type TabProps } from "./shared";

export function NoticeTab({ act, busy, fail }: TabProps) {
  const [message, setMessage] = useState("");
  const [live, setLive] = useState("");

  useEffect(() => {
    void apiGet<{ message: string }>("/v1/announcement").then((d) => { setMessage(d.message); setLive(d.message); }, fail);
  }, [fail]);

  const save = (value: string, done: string, confirm: string) =>
    act(done, async () => {
      await apiSend("PUT", "/v1/admin/announcement", { message: value });
      forgetCached("/v1/announcement");
      setMessage(value);
      setLive(value);
    }, confirm);

  return (
    <div className={`${card} space-y-3`}>
      <h2 className="flex items-center gap-2 border-b border-line pb-3 font-head text-lg font-bold">
        <span className="text-accent"><Icon name="megaphone" /></span>Site notice
        <span className="ml-auto"><Badge tone={live ? "tag" : "plain"}>{live ? "Active" : "Inactive"}</Badge></span>
      </h2>
      <label className="block text-sm font-semibold">
        Banner message
        <textarea value={message} maxLength={280} rows={3} onChange={(e) => setMessage(e.target.value)}
          placeholder="Shown to everyone at the top of the site" className={`${field} mt-1 p-3 font-normal`} />
      </label>
      <Buttons>
        <button className={`button-quiet ${big}`} disabled={busy || !live} onClick={() => save("", "Notice removed", "Take the notice down?")}>Clear</button>
        <button className={`button ${big}`} disabled={busy || !message.trim()} onClick={() => save(message.trim(), "Notice published", "Show this to everyone?")}>Publish notice</button>
      </Buttons>
    </div>
  );
}
