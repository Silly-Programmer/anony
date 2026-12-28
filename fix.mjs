#!/usr/bin/env node
// fix-deleted-post-cache.mjs — run from repo root (anony-main/).
// Ensures posts deleted/nuked elsewhere (or opened via dead link -> 404) are
// immediately removed from the cached feeds and any mounted Feed list.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const at = (...p) => join(root, ...p);

const patch = (p, fn) => {
    const full = at(p);
    if (!existsSync(full)) throw new Error(`missing file: ${p}`);
    const before = readFileSync(full, "utf8");
    const after = fn(before);
    if (after === before) { console.log("unchanged", p); return; }
    writeFileSync(full, after);
    console.log("patched", p);
};

// ─────────────────────────────────────────────────────────────────────────────
// 1. PostPage.tsx — dispatch "post-deleted" on any 404 from /v1/posts/:id
// ─────────────────────────────────────────────────────────────────────────────
patch("frontend/src/features/posts/PostPage.tsx", (src) => {
    let out = src;

    // Replace the whole load() callback with a version that notifies the cache on 404
    // (both when we already had detail — i.e. deleted while open — and when opening a dead link).
    const oldLoad = /  const load = useCallback\(async \(\) => \{[\s\S]*?\}, \[id, detail\]\);/;
    const newLoad = `  const load = useCallback(async () => {
    try {
      setDetail(await apiGet<Detail>(\`/v1/posts/\${encodeURIComponent(id)}\`));
      setProblem(null);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        // Drop the post from every cached feed immediately so Back to Home is clean.
        window.dispatchEvent(new CustomEvent("post-deleted", { detail: { postId: id } }));
        if (detail) {
          setRemoved(true);
          return;
        }
      }
      setProblem(error);
    }
  }, [id, detail]);`;

    if (!oldLoad.test(out)) {
        throw new Error("PostPage.tsx: load() callback not found");
    }
    out = out.replace(oldLoad, newLoad);

    // Guard the initial effect when id is empty.
    out = out.replace(
        /  useEffect\(\(\) => void load\(\), \[load\]\);/,
        `  useEffect(() => {
    if (!id) return;
    void load();
  }, [load, id]);`,
    );

    return out;
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Feed.tsx — listen for "post-deleted" and drop from live state too
// ─────────────────────────────────────────────────────────────────────────────
patch("frontend/src/features/posts/Feed.tsx", (src) => {
    let out = src;

    if (out.includes('"post-deleted"')) return out; // already has a listener

    // Insert right after the comment-added listener block.
    const anchor = `  useEffect(() => {
    const onComment = (event: Event) => {
      const postId = (event as CustomEvent<{ postId: string }>).detail.postId;
      const bump = (list: Post[]) => list.map((p) => (p.id === postId ? { ...p, reply_count: p.reply_count + 1 } : p));
      setPosts(bump);
    };
    window.addEventListener("comment-added", onComment);
    return () => window.removeEventListener("comment-added", onComment);
  }, []);`;

    const insert = `${anchor}

  // A post deleted or nuked anywhere (or opened as a dead link) is dropped from the live list.
  useEffect(() => {
    const onDeleted = (event: Event) => {
      const postId = (event as CustomEvent<{ postId: string }>).detail.postId;
      if (!postId) return;
      setPosts((old) => old.filter((p) => p.id !== postId));
      setIncoming((old) => old.filter((p) => p.id !== postId));
    };
    window.addEventListener("post-deleted", onDeleted);
    return () => window.removeEventListener("post-deleted", onDeleted);
  }, []);`;

    if (!out.includes(anchor)) {
        throw new Error("Feed.tsx: comment-added listener block not found");
    }
    out = out.replace(anchor, insert);
    return out;
});

console.log("\nDone. Rebuild/redeploy the frontend.");