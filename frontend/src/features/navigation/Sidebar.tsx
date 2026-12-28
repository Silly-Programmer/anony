"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cachedGet } from "@/shared/api-client";

const items = [
  { href: "/", label: "Home", icon: "M4 11l8-7 8 7v9h-5v-6H9v6H4z" },
  { href: "/popular", label: "Popular", icon: "M9 4L7 20M17 4l-2 16M4 9h16M3 15h16" },
  { href: "/nsfw", label: "18+", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6 6l12 12" },
  { href: "/settings", label: "Settings", icon: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4" },
  { href: "/about", label: "About", icon: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" },
];

export function Sidebar() {
  const path = usePathname().replace(/(.)\/$/, "$1");
  const [nsfw, setNsfw] = useState(false);
  useEffect(() => void cachedGet<{ nsfw_enabled: boolean }>("/v1/feeds/config").then((c) => setNsfw(c.nsfw_enabled), () => { }), []);
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:flex md:h-screen md:w-20 lg:w-(--sidebar) lg:px-[calc(var(--gutter)*0.75)] lg:pt-5 md:shrink-0 md:flex-col md:border-t-0 md:border-r md:bg-transparent md:p-4"
    >
      <Link href="/" className="hidden items-center gap-2 px-2 py-2 lg:flex" aria-label="Chalk, home">
        <img src="/logo.svg" alt="" width={36} height={36} className="size-9" />
        <span className="font-head text-2xl font-bold tracking-tight text-text">Chalk<span className="text-tag">.</span></span>
        <span className="ml-auto font-mono text-xs text-tag">ANON</span>
      </Link>
      <ul className="flex justify-around md:mt-4 md:block md:space-y-1">
        {items.filter((item) => item.href !== "/nsfw" || nsfw).map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={path === item.href ? "page" : undefined}
              className="flex flex-col items-center gap-1 px-3 py-2 text-xs text-muted aria-[current=page]:font-bold aria-[current=page]:text-accent md:rounded md:py-1.5 lg:flex-row lg:gap-4 lg:px-3 lg:text-sm md:hover:bg-surface md:aria-[current=page]:bg-surface"
            >
              <svg aria-hidden viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2"><path d={item.icon} /></svg>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
      <button onClick={() => window.dispatchEvent(new Event("compose"))} aria-label="Write a post"
        className="button fixed right-4 bottom-20 z-10 !size-14 !px-0 text-2xl shadow-lg md:static md:mt-4 md:!size-auto md:!min-h-10 md:text-sm">
        <span aria-hidden className="lg:hidden">+</span><span className="hidden lg:inline">Post note</span>
      </button>
      <Link href="/settings" className="panel mt-auto hidden text-sm lg:block">
        <span className="block font-semibold text-muted">Session</span>
        <span className="mt-1 flex items-center gap-2"><span className="size-2 rounded-full bg-tag" />anonymous</span>
        <span className="text-muted">No profile. No username.</span>
      </Link>
    </nav>
  );
}