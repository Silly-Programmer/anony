"use client";

import { useEffect, useState } from "react";
import { cachedGet } from "@/shared/api-client";

/** The notice an admin posted, on every page. Silent if there is none or it cannot be read. */
export function Banner() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    void cachedGet<{ message: string }>("/v1/announcement").then((d) => setMessage(d.message), () => {});
  }, []);
  if (!message) return null;
  return <p role="status" className="panel mb-3 border-accent text-sm break-words">{message}</p>;
}
