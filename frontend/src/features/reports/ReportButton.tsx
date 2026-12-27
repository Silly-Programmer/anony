"use client";

import { useState } from "react";
import { Icon } from "@/shared/ui/Icon";
import { apiSend, errorText } from "@/shared/api-client";
import { notify } from "@/shared/ui/toast";

const reasons = {
  child_safety: "Child safety",
  intimate_image: "Private intimate content",
  illegal: "Other illegal content",
  adult: "Adult content",
  harassment: "Harassment",
  spam: "Spam",
  other: "Something else",
};

export function ReportButton(props: { type: "post" | "comment"; id: string }) {
  const [message, setMessage] = useState("");

  async function send(category: string) {
    try {
      await apiSend("POST", "/v1/reports", { target_type: props.type, target_id: props.id, category });
      setMessage("Reported");
    } catch (error) {
      notify(errorText(error), "error");
    }
  }

  if (message) return <span role="status" className="text-sm text-muted">{message}</span>;
  return (
    <span className="action relative ml-auto focus-within:outline-2 focus-within:outline-accent">
      <Icon name="flag" />
      <select aria-label="Report" value="" onChange={(event) => send(event.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
      <option value="" disabled>Report</option>
      {Object.entries(reasons).map(([value, label]) => (
        <option key={value} value={value} className="bg-surface text-text">{label}</option>
      ))}
    </select>
    </span>
  );
}
