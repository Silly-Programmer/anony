"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/shared/api-client";

/** The notice an admin posted, on every page. Silent if there is none or it cannot be read. */
export function Banner() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    const load = () => void apiGet<{ message: string }>("/v1/announcement").then((d) => setMessage(d.message), () => {});
    load();
    window.addEventListener("announcement", load);
    return () => window.removeEventListener("announcement", load);
  }, []);
  if (!message) return null;
  return <p role="status" className="panel mb-3 border-accent text-sm break-words">{message}</p>;
}
