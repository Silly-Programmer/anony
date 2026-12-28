"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { apiGet, apiSend, ApiError, errorText } from "@/shared/api-client";
import { notify } from "@/shared/ui/toast";
import { AppealsTab } from "./AppealsTab";
import { ContentTab } from "./ContentTab";
import { DeleteTab } from "./DeleteTab";
import { HistoryTab } from "./HistoryTab";
import { ImagesTab } from "./ImagesTab";
import { KeptTab } from "./KeptTab";
import { NoticeTab } from "./NoticeTab";
import { ReportsTab } from "./ReportsTab";
import { big, type Act } from "./shared";

interface Overview {
  open_reports: number;
  open_appeals: number;
  held_images: number;
  posts_today: number;
  active_pauses: number;
}

const TABS = ["Reports", "Images", "Appeals", "Content", "Delete", "Kept", "History", "Notice"] as const;
type Tab = (typeof TABS)[number];

/** For admins. Sign-in lasts as long as the server-side session. */
export function ReviewDesk() {
  // null while we do not yet know.
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [login, setLogin] = useState({ username: "", password: "", code: "" });
  const [tab, setTab] = useState<Tab>("Reports");
  const [focus, setFocus] = useState("");
  const [search, setSearch] = useState("");
  const [tick, setTick] = useState(0);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const wasIn = useRef(false);

  const fail = useCallback((error: unknown) => {
    // Only a refused session shows the sign-in form. Other errors keep the screen.
    if (error instanceof ApiError && error.status === 401) {
      setSignedIn(false);
      setProblem(wasIn.current ? error.message : "");
    } else setProblem(errorText(error));
  }, []);

  const loadOverview = useCallback(
    () =>
      apiGet<Overview>("/v1/admin/overview").then((data) => {
        wasIn.current = true;
        setOverview(data);
        setSignedIn(true);
        return data;
      }),
    [],
  );

  // An alert link opens the item it is about.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "appeals") setTab("Appeals");
    setFocus(params.get("id") ?? "");
  }, []);

  useEffect(() => {
    loadOverview().then(() => setProblem(""), fail);
  }, [tick, loadOverview, fail]);

  // Look for new reports every 30 seconds while the page is in front.
  useEffect(() => {
    if (!signedIn) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && !working.current) setTick((n) => n + 1);
    }, 30_000);
    return () => clearInterval(timer);
  }, [signedIn]);

  const act: Act = async (done, change, confirm) => {
    if (working.current || (confirm && !window.confirm(confirm))) return;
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
    setTick((n) => n + 1);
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
      setTick((n) => n + 1);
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
    setProblem("");
  }

  const field = "min-h-11 min-w-0 rounded-full border border-line bg-surface px-4 text-base";
  const count: Partial<Record<Tab, number>> = overview
    ? { Reports: overview.open_reports, Images: overview.held_images, Appeals: overview.open_appeals }
    : {};
  const shared = { act, busy, tick, fail };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Review</h1>
        {signedIn && (
          <div className="flex gap-2">
            <button className={`button-quiet ${big}`} onClick={() => setTick((n) => n + 1)}>Refresh</button>
            <button className={`button-quiet ${big}`} onClick={signOut}>Sign out</button>
          </div>
        )}
      </div>
      {problem && <p role="alert" className="text-danger">{problem}</p>}
      {signedIn === null && !problem && <p role="status" className="text-muted">Loading…</p>}
      {signedIn === false && (
        <form className="grid max-w-sm gap-2" onSubmit={signIn}>
          {(["username", "password", "code"] as const).map((name) => (
            <input key={name} required className={field} type={name === "password" ? "password" : "text"}
              inputMode={name === "code" ? "numeric" : undefined}
              autoComplete={name === "code" ? "one-time-code" : name === "password" ? "current-password" : "username"}
              aria-label={name} placeholder={name === "code" ? "6-digit code" : name[0]!.toUpperCase() + name.slice(1)}
              value={login[name]} onChange={(e) => setLogin({ ...login, [name]: e.target.value })} />
          ))}
          <button className={`button ${big}`} disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
      )}
      {signedIn && overview && (
        <>
          <dl className="grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
            {([["Open reports", overview.open_reports], ["Appeals", overview.open_appeals], ["Images held", overview.held_images],
              ["Posts, 24 h", overview.posts_today], ["Paused now", overview.active_pauses]] as const).map(([name, value]) => (
              <div key={name} className="rounded-xl border border-line bg-surface p-2">
                <dd className="text-xl font-bold">{value}</dd>
                <dt className="text-xs text-muted">{name}</dt>
              </div>
            ))}
          </dl>
          <div className="grid grid-cols-3 gap-1 sm:flex">
            {TABS.map((name) => (
              <button key={name} aria-pressed={tab === name} onClick={() => { setTab(name); setSearch(""); }}
                className={`button-quiet ${big} aria-pressed:border-accent aria-pressed:font-bold`}>
                {name}{count[name] ? ` (${count[name]})` : ""}
              </button>
            ))}
          </div>
          {busy && <p role="status" className="text-sm text-muted">Working…</p>}
          {tab === "Reports" && (
            <>
              {focus && <button className="button-quiet" onClick={() => { setSearch(focus); setTab("Content"); }}>Find the linked item</button>}
              <ReportsTab {...shared} focus={focus} />
            </>
          )}
          {tab === "Images" && <ImagesTab {...shared} />}
          {tab === "Appeals" && <AppealsTab {...shared} />}
          {tab === "Content" && <ContentTab {...shared} initial={search} onErase={(id) => { setSearch(id); setTab("Delete"); }} />}
          {tab === "Delete" && <DeleteTab {...shared} initial={search} />}
          {tab === "Kept" && <KeptTab {...shared} />}
          {tab === "History" && <HistoryTab {...shared} />}
          {tab === "Notice" && <NoticeTab {...shared} />}
        </>
      )}
    </div>
  );
}
