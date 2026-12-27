#!/usr/bin/env node
// apply-fixes.mjs — run from the repo root (anony-main/).
// Applies: robots.txt, offline page, offline/slow error pages, themed report menu,
// post confirmation dialog, Composer cancel handling, and removes all testing.
import { mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from "node:fs";
import { globSync } from "node:fs";
import { dirname, join } from "node:path";

const root = process.cwd();
const at = (...p) => join(root, ...p);
const write = (path, content) => {
    mkdirSync(dirname(at(path)), { recursive: true });
    writeFileSync(at(path), content);
    console.log("wrote", path);
};
const patch = (path, fn) => {
    const before = readFileSync(at(path), "utf8");
    const after = fn(before);
    if (after === before) throw new Error(`no change applied to ${path}`);
    writeFileSync(at(path), after);
    console.log("patched", path);
};

// 1. robots.txt
write("frontend/public/robots.txt", `User-agent: *
Allow: /
Disallow: /admin
Disallow: /settings
Disallow: /post
Disallow: /nsfw
`);

// 2. offline page
write("frontend/src/app/offline/page.tsx", `import Link from "next/link";

export default function OfflinePage() {
  return (
    <div className="py-16 text-center">
      <p className="font-head text-lg font-bold">You are offline</p>
      <p className="mt-1 text-sm text-muted">
        Check your connection. Your drafts are kept on this device and will still be here.
      </p>
      <Link href="/" className="button-quiet mt-4 inline-flex items-center">Try home</Link>
    </div>
  );
}
`);

// 3. error.tsx (offline/slow aware)
write("frontend/src/app/error.tsx", `"use client";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const slow = /timeout|too long/i.test(error?.message ?? "");
  return (
    <div role="alert" className="py-16 text-center">
      <p className="font-head text-lg font-bold">
        {offline ? "You are offline" : slow ? "This is taking too long" : "This page hit a problem"}
      </p>
      <p className="mt-1 text-sm text-muted">
        {offline
          ? "Reconnect and try again. Your drafts are safe."
          : slow
            ? "The server is slow to answer. Try again in a moment."
            : "Your drafts are safe."}
      </p>
      <button className="button mt-4" onClick={reset}>Try again</button>
    </div>
  );
}
`);

// 4. OfflineBanner with slow-network
write("frontend/src/shared/ui/OfflineBanner.tsx", `"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const subscribe = (change: () => void) => {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
};

function useSlowNetwork(): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const connection = (navigator as unknown as {
      connection?: { effectiveType?: string; addEventListener?: (t: string, f: () => void) => void; removeEventListener?: (t: string, f: () => void) => void };
    }).connection;
    if (!connection) return;
    const update = () => setSlow(connection.effectiveType === "slow-2g" || connection.effectiveType === "2g");
    update();
    connection.addEventListener?.("change", update);
    return () => connection.removeEventListener?.("change", update);
  }, []);
  return slow;
}

export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const slow = useSlowNetwork();
  if (!online) {
    return <p role="status" className="panel mb-3 text-sm">You are offline. Your drafts are kept on this device.</p>;
  }
  if (slow) {
    return <p role="status" className="panel mb-3 text-sm">Slow connection. Content may take a while to load.</p>;
  }
  return null;
}
`);

// 5. ReportButton (themed menu)
write("frontend/src/features/reports/ReportButton.tsx", `"use client";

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
`);

// 6. Composer: add CancelError + swallow it in submit
patch("frontend/src/features/composer/Composer.tsx", (src) => {
    let out = src;
    if (!out.includes("class CancelError")) {
        const lines = out.split("\n");
        const lastImport = Math.max(...lines.map((l, i) => (l.startsWith("import ") ? i : -1)));
        lines.splice(lastImport + 1, 0, "", 'export class CancelError extends Error { constructor() { super("cancelled"); } }');
        out = lines.join("\n");
    }
    const old = `    } catch (error) {
      setProblem(errorText(error));
    }
    setBusy(false);`;
    const neu = `    } catch (error) {
      if (!(error instanceof CancelError)) setProblem(errorText(error));
    }
    setBusy(false);`;
    if (!out.includes(old)) throw new Error("Composer submit catch block not found");
    return out.replace(old, neu);
});

// 7. PostComposer: confirmation dialog
write("frontend/src/features/posts/PostComposer.tsx", `"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CancelError, Composer } from "@/features/composer/Composer";
import { AddImages, Previews, useImages } from "@/features/uploads/ImagePicker";
import { apiSend, isOptedIn } from "@/shared/api-client";
import { notify } from "@/shared/ui/toast";
import type { FeedConfig, Post } from "./types";

export function PostComposer(props: {
  config: FeedConfig;
  rating: "general" | "nsfw";
  autoFocus?: boolean;
  draft?: string;
  onPosted: (post: Post) => void;
}) {
  const [sensitive, setSensitive] = useState(false);
  const [movedAway, setMovedAway] = useState(false);
  const { config } = props;
  const images = useImages(config.images);
  const canMark = props.rating === "general" && config.nsfw_enabled && isOptedIn();
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<{ body: string; rating: "general" | "nsfw"; resolve: () => void; reject: (e: Error) => void } | null>(null);
  const choice = useRef<"publish" | "cancel" | null>(null);

  async function publish(body: string, rating: "general" | "nsfw") {
    const media_ids = images.ids;
    const post = await apiSend<Post>("POST", "/v1/posts", { body, rating, media_ids });
    images.clear();
    notify("Posted");
    setSensitive(false);
    setMovedAway(rating !== props.rating);
    if (rating === props.rating) props.onPosted(post);
  }

  return (
    <>
      <Composer
        autoFocus={props.autoFocus}
        label={props.rating === "nsfw" ? "Write a sensitive post" : "What do you want to say?"}
        action="Post"
        maxLength={config.max_text_length}
        draft={props.draft ?? \`post:\${props.rating}\`}
        canSendEmpty={images.items.length > 0}
        waiting={!images.ready}
        onFiles={config.images ? images.add : undefined}
        attachments={<Previews images={images} />}
        options={
          <>
            {config.images && <AddImages images={images} />}
            {canMark && (
              <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
                <input type="checkbox" checked={sensitive} onChange={(event) => setSensitive(event.target.checked)} className="accent-accent" />
                Sensitive (18+)
              </label>
            )}
          </>
        }
        onSubmit={(body) =>
          new Promise<void>((resolve, reject) => {
            const rating = sensitive ? "nsfw" : props.rating;
            pending.current = { body, rating, resolve, reject };
            choice.current = null;
            dialog.current?.showModal();
          })
        }
      />
      <dialog
        ref={dialog}
        aria-label="Confirm post"
        onClose={() => {
          const current = pending.current;
          pending.current = null;
          if (!current) return;
          if (choice.current === "publish") {
            publish(current.body, current.rating).then(current.resolve, current.reject);
          } else {
            current.reject(new CancelError());
          }
        }}
        className="m-auto w-[min(28rem,calc(100%-1rem))] rounded-2xl border border-line bg-bg p-4 text-text backdrop:bg-black/60"
      >
        <p className="font-head text-lg font-bold">Post this?</p>
        <p className="mt-1 text-sm text-muted">
          {sensitive
            ? "This will appear in the 18+ section."
            : images.items.length > 0
              ? "Your images will be checked before others can see this post."
              : "Anyone can read it. You can delete it later from this browser."}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="button-quiet" onClick={() => { choice.current = "cancel"; dialog.current?.close(); }}>
            Cancel
          </button>
          <button type="button" className="button" onClick={() => { choice.current = "publish"; dialog.current?.close(); }}>
            Post
          </button>
        </div>
      </dialog>
      {movedAway && (
        <p role="status" className="mt-2 text-sm text-muted">
          Posted in the <Link href="/nsfw" className="text-accent underline">18+ section</Link>.
        </p>
      )}
    </>
  );
}
`);

// 8. backend/package.json: drop test script
patch("backend/package.json", (src) => {
    const data = JSON.parse(src);
    delete data.scripts.test;
    return JSON.stringify(data, null, 2) + "\n";
});

// 9. frontend/package.json: drop test script
patch("frontend/package.json", (src) => {
    const data = JSON.parse(src);
    delete data.scripts.test;
    return JSON.stringify(data, null, 2) + "\n";
});

// 10. delete test files
if (existsSync(at("backend/tests"))) {
    rmSync(at("backend/tests"), { recursive: true, force: true });
    console.log("removed backend/tests");
}
for (const file of globSync("**/*.test.ts", { cwd: at("frontend/src") })) {
    rmSync(at("frontend/src", file), { force: true });
    console.log("removed frontend/src/" + file);
}

// 11. drop testing environment
if (existsSync(at("config/testing.toml"))) {
    rmSync(at("config/testing.toml"));
    console.log("removed config/testing.toml");
}
patch("backend/src/core/config.ts", (src) =>
    src
        .replace('export type Environment = "development" | "testing" | "production";', 'export type Environment = "development" | "production";')
        .replace('if (value === "development" || value === "testing" || value === "production") return value;', 'if (value === "development" || value === "production") return value;'),
);

console.log("\nAll fixes applied.");