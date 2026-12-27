"use client";

import { useEffect, useState } from "react";
import { hiddenPosts, unhideAll } from "./hidden";

/** Settings card to bring hidden posts back. */
export function HiddenPosts() {
  const [count, setCount] = useState(0);
  useEffect(() => setCount(hiddenPosts().length), []);
  return (
    <section className="rounded-(--radius) border border-line bg-surface p-4">
      <h2 className="font-medium">Hidden posts</h2>
      <p className="mt-1 text-sm opacity-70">{count ? `${count} hidden in this browser.` : "You have not hidden any posts."}</p>
      {count > 0 && <button className="button-quiet mt-3" onClick={() => { unhideAll(); setCount(0); }}>Show them again</button>}
    </section>
  );
}
