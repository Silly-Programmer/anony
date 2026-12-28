#!/usr/bin/env node
// remove-pause-system.mjs — run from repo root (anony-main/).
// Removes the manual "Pause author" system completely, including the pauses table.
// Keeps: Remove / Delete forever, automatic IP rate limits, moderation.
import { readFileSync, writeFileSync, rmSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";

const root = process.cwd();
const at = (...p) => join(root, ...p);

function writeSafe(p, c) {
    const full = at(p);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, c);
    console.log("wrote", p);
}

const patch = (p, fn) => {
    const full = at(p);
    if (!existsSync(full)) { console.log("skip (missing)", p); return; }
    const before = readFileSync(full, "utf8");
    const after = fn(before);
    if (after === before) { console.log("unchanged", p); return; }
    writeFileSync(full, after);
    console.log("patched", p);
};

const drop = (p) => {
    const full = at(p);
    if (existsSync(full)) { rmSync(full); console.log("removed", p); }
};

// ─────────────────────────────────────────────────────────────────────────────
// 1. Delete the pauses feature entirely.
// ─────────────────────────────────────────────────────────────────────────────
drop("backend/src/features/pauses/index.ts");
const pausesDir = at("backend/src/features/pauses");
if (existsSync(pausesDir)) {
    try { rmSync(pausesDir, { recursive: true, force: true }); console.log("removed backend/src/features/pauses"); } catch { }
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. app.ts — remove pauseRoutes import + registration + pause gate.
// ─────────────────────────────────────────────────────────────────────────────
patch("backend/src/app.ts", (src) => {
    let out = src;

    out = out.replace(
        /import \{ pauseRoutes, until as pausedUntil \} from "\.\/features\/pauses\/index\.ts";\n/,
        "",
    );
    out = out.replace(
        /import \{ pauseRoutes \} from "\.\/features\/pauses\/index\.ts";\n/,
        "",
    );
    out = out.replace(
        /    \/\/ One gate for every way of publishing\. It must be added before those routes\.\n[\s\S]*?    \}\);\n/,
        "",
    );
    out = out.replace(
        /\s*pauseRoutes\(app, \{ pool, identity, admin, max_tracked_clients: settings\.security\.max_tracked_clients \}\);\n/,
        "",
    );

    return out;
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. admin_desk — remove activePauses import & usage.
// ─────────────────────────────────────────────────────────────────────────────
patch("backend/src/features/admin_desk/index.ts", (src) => {
    let out = src;
    out = out.replace(
        /import \{ activePauses \} from "\.\.\/pauses\/index\.ts";\n/,
        "",
    );
    out = out.replace(
        /const \[reports, images, today, pauses\] = await Promise\.all\(\[\n      countOpen\(pool\), heldCount\(pool\), posts\.countRecent\(pool\), activePauses\(pool\),\n    \]\);/,
        `const [reports, images, today] = await Promise.all([\n      countOpen(pool), heldCount(pool), posts.countRecent(pool),\n    ]);`,
    );
    out = out.replace(
        /return \{ open_reports: reports, open_appeals: 0, held_images: images, posts_today: today, active_pauses: pauses \};/,
        `return { open_reports: reports, open_appeals: 0, held_images: images, posts_today: today, active_pauses: 0 };`,
    );
    return out;
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. Frontend — remove Pause author UI + Pause length + KeptTab paused view.
// ─────────────────────────────────────────────────────────────────────────────
patch("frontend/src/features/admin/ContentTab.tsx", (src) => {
    let out = src;
    out = out.replace(/  const \[hours, setHours\] = useState\(24\);\n/, "");
    out = out.replace(
        /      <label className="flex items-center gap-2 text-sm">\n        Pause length\n        <select value=\{hours\} onChange=\{\(e\) => setHours\(Number\(e\.target\.value\)\)\} className="min-h-11 rounded-md border border-line bg-surface px-2">\n          <option value=\{1\}>1 hour<\/option><option value=\{24\}>1 day<\/option><option value=\{168\}>7 days<\/option><option value=\{720\}>30 days<\/option>\n        <\/select>\n      <\/label>\n/,
        "",
    );
    out = out.replace(
        /\n\s*<button className=\{`button-quiet \$\{big\}`\} disabled=\{busy\} onClick=\{\(\) => act\("Author paused", \(\) => apiSend\("POST", "\/v1\/admin\/pauses", \{ \.\.\.target\(item\), hours \}\), "Pause this author, without a strike\?"\)\}>Pause author<\/button>/,
        "",
    );
    return out;
});

patch("frontend/src/features/admin/ReportsTab.tsx", (src) => {
    let out = src;
    out = out.replace(
        /\n\s*<button className=\{`button-quiet \$\{big\}`\} disabled=\{busy\} onClick=\{\(\) => act\("Author paused for 24 hours", \(\) => apiSend\("POST", "\/v1\/admin\/pauses", \{ \.\.\.target\(report\), hours: 24 \}\), "Pause this author for 24 hours, without a strike\?"\)\}>Pause 24 h<\/button>/,
        "",
    );
    return out;
});

patch("frontend/src/features/admin/KeptTab.tsx", (src) => {
    let out = src;
    out = out.replace(
        /const VIEWS = \[\["paused", "Paused authors"\], \["preserved", "Held for legal reasons"\], \["dismissed", "Kept after report"\]\] as const;/,
        `const VIEWS = [["preserved", "Held for legal reasons"], ["dismissed", "Kept after report"]] as const;`,
    );
    out = out.replace(
        /const EMPTY: Record<View, string> = \{ paused: "Nobody is paused without a strike\.", preserved: "Nothing is being held\.", dismissed: "No dismissed reports\." \};/,
        `const EMPTY: Record<View, string> = { preserved: "Nothing is being held.", dismissed: "No dismissed reports." };`,
    );
    out = out.replace(/  const \[view, setView\] = useState<View>\("paused"\);/g, `  const [view, setView] = useState<View>("preserved");`);
    out = out.replace(
        /    const load = view === "paused"\n      \? apiGet<\{ pauses: Item\[\] \}>\("\/v1\/admin\/pauses"\)\.then\(\(d\) => \(\{ items: d\.pauses, more: false \}\)\)\n      : apiGet<\{ items: Item\[\]; more: boolean \}>\(`\/v1\/admin\/kept\?view=\$\{view\}&limit=\$\{limit\}`\);/,
        `    const load = apiGet<{ items: Item[]; more: boolean }>(\`/v1/admin/kept?view=\${view}&limit=\${limit}\`);`,
    );
    out = out.replace(
        /\n\s*\{view === "paused" && \(\n\s*<Buttons>\n\s*<button className=\{`button-quiet \$\{big\}`\} disabled=\{busy\} onClick=\{\(\) => act\("Unpaused", \(\) => apiSend\("POST", `\/v1\/admin\/pauses\/\$\{item\.id\}\/lift`\), "Let this author post again\?"\)\}>Unpause<\/button>\n\s*<\/Buttons>\n\s*\)\}/,
        "",
    );
    return out;
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. Migration: drop the pauses table (nothing reads it anymore).
// ─────────────────────────────────────────────────────────────────────────────
if (!existsSync(at("backend/migrations/0013_drop_pauses.sql"))) {
    writeSafe("backend/migrations/0013_drop_pauses.sql", `-- Manual pauses were removed in favour of automatic IP rate limits.
DROP TABLE IF EXISTS pauses;
`);
}

console.log("\nDone. Manual pause system + pauses table removed.");