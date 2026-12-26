"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { theme } from "@/theme/theme";

// Add or reorder menu entries here. Icons are 24px line paths.
const items = [
  { href: "/", label: "Home", icon: "M4 11l8-7 8 7v9h-5v-6H9v6H4z" },
  { href: "/popular", label: "Popular", icon: "M4 17l6-6 4 4 6-8M15 7h5v5" },
  { href: "/settings", label: "Settings", icon: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4" },
  { href: "/about", label: "Privacy", icon: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" },
];

export function Sidebar() {
  const path = usePathname().replace(/(.)\/$/, "$1");
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:flex md:h-screen md:w-(--sidebar) md:shrink-0 md:flex-col md:border-t-0 md:border-r md:bg-transparent md:p-4"
    >
      <Link href="/" className="hidden px-3 py-2 text-xl font-bold tracking-tight md:block">{theme.appName}</Link>
      <ul className="flex justify-around md:mt-4 md:block md:space-y-1">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={path === item.href ? "page" : undefined}
              className="flex flex-col items-center gap-1 px-3 py-2 text-xs text-muted aria-[current=page]:font-bold aria-[current=page]:text-accent md:flex-row md:gap-3 md:rounded-(--radius) md:text-base md:hover:bg-surface md:aria-[current=page]:bg-surface"
            >
              <svg aria-hidden viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2"><path d={item.icon} /></svg>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/?write" className="button mt-4 hidden text-center md:block">Write a post</Link>
      <p className="mt-auto hidden px-3 text-sm text-muted md:block">No account, no username.</p>
    </nav>
  );
}
