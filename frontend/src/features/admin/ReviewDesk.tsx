"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiGet, apiSend, ApiError, errorText } from "@/shared/api-client";

interface HeldImage {
  id: string;
  url: string;
  viewable: boolean;
  score: number | null;
  post: { id: string; body: string; rating: string } | null;
}
interface Report {
  target_type: "post" | "comment";
  target_id: string;
  categories: string[];
  urgent: boolean;
  reports: number;
  content: { body: string } | null;
}

/** For admins. Sign-in lasts as long as the server-side session. */
interface Violation {
  id: string;
  reason: string;
  created_at: string;
  appeal: string | null;
  appeal_text: string | null;
}
interface Entry {
  admin: string;
  action: string;
  created_at: string;
}

export function ReviewDesk() {
  const [login, setLogin] = useState({ username: "", password: "", code: "" });
  const [images, setImages] = useState<HeldImage[] | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [violations, setViolations] = useState<Violation[]>([]);
  const [log, setLog] = useState<Entry[]>([]);
  const [problem, setProblem] = useState("");

  const load = useCallback(async () => {
    try {
      setReports((await apiGet<{ reports: Report[] }>("/v1/admin/reports")).reports);
      // Absent while uploads are switched off.
      const queue = await apiGet<{ media: HeldImage[] }>("/v1/admin/media").catch(() => ({ media: [] }));
      setViolations((await apiGet<{ violations: Violation[] }>("/v1/admin/violations")).violations);
      setLog((await apiGet<{ entries: Entry[] }>("/v1/admin/audit")).entries);
      setImages(queue.media);
      setProblem("");
    } catch (error) {
      setImages(null);
      // Not signed in looks like "not found".
      setProblem(error instanceof ApiError && error.status === 404 ? "" : errorText(error));
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    try {
      await apiSend("POST", "/v1/admin/session", { ...login, code: login.code.replace(/\s/g, "") });
      setLogin({ username: "", password: "", code: "" });
      await load();
    } catch (error) {
      setProblem(errorText(error));
    }
  }

  async function act(path: string, body: object) {
    try {
      await apiSend("POST", path, body);
      await load();
    } catch (error) {
      setProblem(errorText(error));
    }
  }

  async function signOut() {
    await apiSend("DELETE", "/v1/admin/session").catch(() => {});
    setImages(null);
  }

  const field = "min-w-0 rounded-full border border-line bg-surface px-4 py-2 text-base";

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Review</h1>
      {!images ? (
        <form className="grid max-w-sm gap-2" onSubmit={signIn}>
          {(["username", "password", "code"] as const).map((name) => (
            <input key={name} required className={field} type={name === "password" ? "password" : "text"}
              inputMode={name === "code" ? "numeric" : undefined}
              autoComplete={name === "code" ? "one-time-code" : name === "password" ? "current-password" : "username"}
              aria-label={name} placeholder={name === "code" ? "6-digit code" : name[0]!.toUpperCase() + name.slice(1)}
              value={login[name]} onChange={(e) => setLogin({ ...login, [name]: e.target.value })} />
          ))}
          <button className="button">Sign in</button>
        </form>
      ) : (
        <button className="button-quiet" onClick={signOut}>Sign out</button>
      )}
      {problem && <p role="alert" className="text-danger">{problem}</p>}
      {images && (
        <>
          <h2 className="font-head font-bold">Images waiting ({images.length})</h2>
          {images.map((image) => (
            <article key={image.id} className="panel space-y-2">
              {image.viewable ? <Blurred url={image.url} /> : <p className="text-muted">This image could not be processed.</p>}
              <p className="text-sm text-muted">
                {image.post?.rating === "nsfw" ? "Sensitive section" : "General"} · score {image.score === null ? "none" : image.score.toFixed(3)}
              </p>
              {image.post?.body && <p className="whitespace-pre-wrap break-words">{image.post.body}</p>}
              <div className="flex flex-wrap gap-2">
                <button className="button" disabled={!image.viewable} onClick={() => act(`/v1/admin/media/${image.id}`, { action: "approve" })}>Approve</button>
                <button className="button-quiet text-danger" onClick={() => act(`/v1/admin/media/${image.id}`, { action: "reject" })}>Reject post</button>
                <button className="button-quiet text-danger" onClick={() => act(`/v1/admin/media/${image.id}`, { action: "strike" })}>Reject and strike</button>
              </div>
            </article>
          ))}
          <h2 className="font-head font-bold">Reports ({reports.length})</h2>
          {reports.map((report) => {
            const target = { target_type: report.target_type, target_id: report.target_id };
            return (
              <article key={report.target_id} className="panel space-y-2">
                <p className={`text-sm ${report.urgent ? "font-bold text-danger" : "text-muted"}`}>
                  {report.urgent && "Urgent · "}{report.categories.join(", ")} · {report.reports} {report.reports === 1 ? "report" : "reports"}
                </p>
                <p className="whitespace-pre-wrap break-words">{report.content?.body || "(no text)"}</p>
                <div className="flex flex-wrap gap-2">
                  <button className="button" onClick={() => act("/v1/admin/decisions", { ...target, action: "remove" })}>Remove</button>
                  <button className="button-quiet text-danger" onClick={() => act("/v1/admin/decisions", { ...target, action: "strike" })}>Remove and strike</button>
                  <button className="button-quiet" onClick={() => act("/v1/admin/decisions", { ...target, action: "dismiss" })}>Dismiss</button>
                </div>
              </article>
            );
          })}
          <h2 className="font-head font-bold">Strikes and appeals ({violations.length})</h2>
          {violations.map((v) => (
            <article key={v.id} className="panel space-y-2 text-sm">
              <p>{v.reason} · {new Date(v.created_at).toLocaleDateString()}{v.appeal && ` · appeal ${v.appeal}`}</p>
              {v.appeal_text && <p className="whitespace-pre-wrap break-words">{v.appeal_text}</p>}
              <div className="flex flex-wrap gap-2">
                <button className="button-quiet" onClick={() => act(`/v1/admin/violations/${v.id}`, { accept: true })}>Lift strike</button>
                {v.appeal === "open" && <button className="button-quiet" onClick={() => act(`/v1/admin/violations/${v.id}`, { accept: false })}>Decline appeal</button>}
              </div>
            </article>
          ))}
          <h2 className="font-head font-bold">Audit log</h2>
          <ul className="panel space-y-1 font-mono text-xs">
            {log.map((entry, i) => <li key={i} className="break-words">{new Date(entry.created_at).toLocaleString()} · {entry.admin} · {entry.action}</li>)}
          </ul>
        </>
      )}
    </div>
  );
}

function Blurred({ url }: { url: string }) {
  const [shown, setShown] = useState(false);
  return (
    <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Blur image" : "Show image"} className="block cursor-pointer overflow-hidden rounded-md">
      <img src={url} alt="Waiting for review" referrerPolicy="no-referrer" className={`max-h-96 ${shown ? "" : "blur-2xl"}`} />
    </button>
  );
}
