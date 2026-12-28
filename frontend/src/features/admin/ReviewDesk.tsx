"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { apiGet, apiSend, ApiError, errorText } from "@/shared/api-client";
import { Icon } from "@/shared/ui/Icon";
import { useConfirm } from "@/shared/ui/ConfirmDialog";
import { timeAgo, useNow } from "@/shared/ui/time";
import { notify } from "@/shared/ui/toast";
import { ContentTab } from "./ContentTab";
import { DeleteTab } from "./DeleteTab";
import { HistoryTab } from "./HistoryTab";
import { ImagesTab } from "./ImagesTab";
import { KeptTab } from "./KeptTab";
import { NoticeTab } from "./NoticeTab";
import { ReportsTab } from "./ReportsTab";
import { Badge, big, card, Chips, field, type Act } from "./shared";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";

interface Overview {
  open_reports: number;
  open_appeals: number;
  held_images: number;
  posts_today: number;
  active_pauses: number;
}

const SECTIONS = [
  { id: "reports", label: "Reports", icon: "flag", group: "Queues", hint: "What visitors have flagged, urgent first." },
  { id: "images", label: "Images held", icon: "image", group: "Queues", hint: "Uploads waiting for a decision." },
  { id: "kept", label: "Kept & paused", icon: "pause", group: "Queues", hint: "Paused authors, held content and dismissed reports." },
  { id: "delete", label: "Delete forever", icon: "trash", group: "Tools & logs", hint: "Permanent removal by ID or link." },
  { id: "content", label: "All content", icon: "list", group: "Tools & logs", hint: "Newest posts and replies, or find one." },
  { id: "history", label: "History", icon: "history", group: "Tools & logs", hint: "Every admin action." },
  { id: "notice", label: "Site notice", icon: "megaphone", group: "Tools & logs", hint: "A banner shown to everyone." },
] as const;
type Section = (typeof SECTIONS)[number]["id"];

const STATS: ReadonlyArray<readonly [string, keyof Overview, Section]> = [
  ["Open reports", "open_reports", "reports"],
  ["Images held", "held_images", "images"],
  ["Posts, 24 h", "posts_today", "content"],
  ["Paused now", "active_pauses", "kept"],
];

const countOf = (overview: Overview, section: Section) => {
  const stat = STATS.find(([, , id]) => id === section && id !== "content");
  return stat && overview[stat[1]];
};

const brand = (
  <span className="flex items-center gap-2 font-head text-2xl font-bold tracking-tight">
    <img src="/logo.svg" alt="" width={36} height={36} className="size-9" />
    <span>Chalk<span className="text-tag">.</span></span>
  </span>
);

const home = (
  <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-text">
    <Icon name="back" />Back to public feed
  </Link>
);

/** For admins. Sign-in lasts as long as the server-side session. */
export function ReviewDesk() {
  // null while we do not yet know.
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [synced, setSynced] = useState("");
  const [login, setLogin] = useState({ username: "", password: "", code: "" });
  const [section, setSection] = useState<Section>("reports");
  const [focus, setFocus] = useState("");
  const [search, setSearch] = useState("");
  const [tick, setTick] = useState(0);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmState, setConfirmState] = useState<{ message: string; run: () => void } | null>(null);
  const working = useRef(false);
  const askConfirm = useConfirm();
  const wasIn = useRef(false);
  const now = useNow(15_000);

  const refresh = () => setTick((n) => n + 1);
  const open = (next: Section, query = "") => {
    setSearch(query);
    setSection(next);
  };

  const fail = useCallback((error: unknown) => {
    // Only a refused session shows the sign-in form. Other errors keep the screen.
    if (error instanceof ApiError && error.status === 401) {
      setSignedIn(false);
      setProblem(wasIn.current ? error.message : "");
    } else setProblem(errorText(error));
  }, []);

  // An alert link opens the item it is about.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
      setFocus(params.get("id") ?? "");
  }, []);

  useEffect(() => {
    apiGet<Overview>("/v1/admin/overview").then((data) => {
      wasIn.current = true;
      setOverview(data);
      setSynced(new Date().toISOString());
      setSignedIn(true);
      setProblem("");
    }, fail);
  }, [tick, fail]);

  // Look for new reports every 30 seconds while the page is in front.
  useEffect(() => {
    if (!signedIn) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && !working.current) setTick((n) => n + 1);
    }, 30_000);
    return () => clearInterval(timer);
  }, [signedIn]);

  const act: Act = async (done, change, confirm) => {
    if (working.current) return;
    if (confirm && !(await askConfirm({ message: confirm, confirmLabel: "Yes, continue" }))) return;
    working.current = true;
    setBusy(true);
    try {
      await change();
      setProblem("");
      notify(done);
    } catch (error) {
      notify(errorText(error), "error");
      fail(error);
    }
    working.current = false;
    setBusy(false);
    refresh();
  };

  async function signIn(event: FormEvent) {
    event.preventDefault();
    if (working.current) return;
    working.current = true;
    setBusy(true);
    try {
      await apiSend("POST", "/v1/admin/session", { ...login, code: login.code.replace(/\s/g, "") });
      setLogin({ username: "", password: "", code: "" });
      setProblem("");
      refresh();
    } catch (error) {
      setProblem(errorText(error));
    }
    working.current = false;
    setBusy(false);
  }

  async function signOut() {
    await apiSend("DELETE", "/v1/admin/session").catch(() => {});
    wasIn.current = false;
    setSignedIn(false);
    setOverview(null);
    setProblem("");
  }

  const alert = problem && <p role="alert" className="text-danger">{problem}</p>;

  if (!signedIn || !overview) {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-4 p-4">
        <div className="flex items-center justify-between">{brand}<Badge tone="tag">ADMIN</Badge></div>
        {signedIn === false ? (
          <form className={`${card} space-y-3`} onSubmit={signIn}>
            <h1 className="font-head text-lg font-bold">Moderator sign in</h1>
            {alert}
            {([["username", "Username", "text", "username"], ["password", "Password", "password", "current-password"], ["code", "6-digit code", "text", "one-time-code"]] as const).map(
              ([name, label, type, autoComplete]) => (
                <label key={name} className="block text-sm font-semibold">
                  {label}
                  <input required type={type} autoComplete={autoComplete} inputMode={name === "code" ? "numeric" : undefined}
                    autoCapitalize="none" spellCheck={false} className={`${field} mt-1 font-normal`}
                    value={login[name]} onChange={(e) => setLogin({ ...login, [name]: e.target.value })} />
                </label>
              ))}
            <button className={`button w-full ${big}`} disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
        ) : (
          alert || <p role="status" className="text-muted">Loading…</p>
        )}
        {problem && signedIn === null && <button className={`button-quiet ${big}`} onClick={refresh}>Try again</button>}
        <div className="text-center">{home}</div>
      </div>
    );
  }

  const current = SECTIONS.find((s) => s.id === section)!;
  const shared = { act, busy, tick, fail };
  const signOutButton = <button className="button-quiet" onClick={signOut}>Sign out</button>;

  return (
    <div className="md:flex">
      <nav aria-label="Admin" className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-1 overflow-y-auto border-r border-line bg-surface p-4 md:flex">
        <div className="flex items-center justify-between px-1">{brand}<Badge tone="tag">ADMIN</Badge></div>
        {home}
        {(["Queues", "Tools & logs"] as const).map((group) => (
          <div key={group} className="mt-2">
            <p className="px-3 text-xs font-semibold text-muted">{group}</p>
            {SECTIONS.filter((s) => s.group === group).map((s) => (
              <button key={s.id} aria-current={section === s.id ? "page" : undefined} onClick={() => open(s.id)}
                className="flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-md border border-transparent px-3 text-sm text-muted hover:text-text aria-[current=page]:border-line aria-[current=page]:bg-bg aria-[current=page]:font-semibold aria-[current=page]:text-accent">
                <Icon name={s.icon} />{s.label}
                <span className="ml-auto font-mono text-xs">{countOf(overview, s.id)}</span>
              </button>
            ))}
          </div>
        ))}
        <div className="mt-auto flex items-center justify-between border-t border-line pt-3">
          <span className="flex items-center gap-2 font-mono text-xs"><span className="size-2 rounded-full bg-tag" />Mod session</span>
          {signOutButton}
        </div>
      </nav>

      <div className="min-w-0 flex-1">
        <header className="flex items-center gap-2 border-b border-line px-(--gutter) py-3 md:py-5">
          <Link href="/" aria-label="Back to public feed" className="action md:!hidden"><Icon name="back" /></Link>
          <div className="min-w-0">
            <h1 className="font-head text-lg leading-tight font-bold md:text-2xl">{current.label}</h1>
            <p className="hidden text-sm text-muted md:block">{current.hint}</p>
          </div>
          <span className="ml-auto hidden font-mono text-xs text-muted lg:block">{synced && `Synced ${timeAgo(synced, Math.max(now, Date.parse(synced)))}`}</span>
          <button onClick={refresh} aria-label="Refresh" className="button-quiet ml-auto inline-flex shrink-0 items-center gap-2 lg:ml-2">
            <Icon name="refresh" /><span className="hidden sm:inline">Refresh</span>
          </button>
          <div className="shrink-0 md:hidden">{signOutButton}</div>
        </header>

        <div className="max-w-5xl space-y-4 px-(--gutter) py-4 pb-10">
          {alert}
          <div className="flex flex-wrap gap-2">
            {STATS.map(([name, key, id]) => (
              <button key={key} onClick={() => open(id)} aria-pressed={section === id}
                className="flex-1 basis-24 cursor-pointer rounded-md border border-line bg-surface p-3 text-left aria-pressed:border-accent aria-pressed:bg-bg aria-pressed:text-accent">
                <span className="block font-mono text-2xl font-bold">{overview[key]}</span>
                <span className="block text-xs text-muted">{name}</span>
              </button>
            ))}
          </div>
          <div className="md:hidden">
            <Chips label="Section" value={section} onChange={(next) => open(next)}
              options={SECTIONS.map((s) => [s.id, countOf(overview, s.id) === undefined ? s.label : `${s.label} (${countOf(overview, s.id)})`] as const)} />
          </div>
          {busy && <p role="status" className="text-sm text-muted">Working…</p>}
          {section === "reports" && (
            <>
              {focus && <button className="button-quiet" onClick={() => open("content", focus)}>Find the linked item</button>}
              <ReportsTab {...shared} focus={focus} onErase={(id) => open("delete", id)} />
            </>
          )}
          {section === "images" && <ImagesTab {...shared} />}
          {section === "kept" && <KeptTab {...shared} />}
          {section === "delete" && <DeleteTab {...shared} initial={search} />}
          {section === "content" && <ContentTab {...shared} initial={search} onErase={(id) => open("delete", id)} />}
          {section === "history" && <HistoryTab {...shared} />}
          {section === "notice" && <NoticeTab {...shared} />}
        </div>
      </div>
      {confirmState && (
        <ConfirmDialog
          message={confirmState.message}
          onClose={() => setConfirmState(null)}
          onConfirm={() => {
            const run = confirmState.run;
            setConfirmState(null);
            void run();
          }}
        />
      )}
    </div>
  );
}
