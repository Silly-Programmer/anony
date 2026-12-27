"use client";

import { useEffect, useRef, useState } from "react";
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
} as const;

export function ReportButton(props: { type: "post" | "comment"; id: string }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function send(category: string) {
    setOpen(false);
    try {
      await apiSend("POST", "/v1/reports", { target_type: props.type, target_id: props.id, category });
      setMessage("Reported");
    } catch (error) {
      notify(errorText(error), "error");
    }
  }

  if (message) return <span role="status" className="text-sm text-muted">{message}</span>;

  return (
    <div ref={ref} className="action relative ml-auto">
      <button
        type="button"
        aria-label="Report"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 text-muted hover:bg-surface hover:text-text"
      >
        <Icon name="flag" />
      </button>
      {open && (
        <ul
          role="menu"
          className="absolute right-0 bottom-full z-20 mb-1 w-56 overflow-hidden rounded-md border border-line bg-surface p-1 text-sm text-text shadow-lg"
        >
          {Object.entries(reasons).map(([value, label]) => (
            <li key={value} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => send(value)}
                className="block w-full cursor-pointer rounded px-3 py-2 text-left hover:bg-bg hover:text-accent focus-visible:bg-bg focus-visible:text-accent focus-visible:outline-none"
              >
                {label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
