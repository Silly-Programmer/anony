"use client";

import { useState, type FormEvent } from "react";
import { apiGet, apiSend, errorText } from "@/shared/api-client";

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

/** For the site owner. The token is kept in memory only, so reloading forgets it. */
export function ReviewDesk() {
  const [token, setToken] = useState("");
  const [images, setImages] = useState<HeldImage[] | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [problem, setProblem] = useState("");
  const auth = { authorization: `Bearer ${token.trim()}` };

  async function load() {
    try {
      setReports((await apiGet<{ reports: Report[] }>("/v1/admin/reports", fetch, auth)).reports);
      // Absent while uploads are switched off.
      const queue = await apiGet<{ media: HeldImage[] }>("/v1/admin/media", fetch, auth).catch(() => ({ media: [] }));
      setImages(queue.media);
      setProblem("");
    } catch (error) {
      setImages(null);
      setProblem(errorText(error));
    }
  }

  async function act(path: string, body: object) {
    try {
      await apiSend("POST", path, body, fetch, auth);
      await load();
    } catch (error) {
      setProblem(errorText(error));
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Review</h1>
      <form className="flex gap-2" onSubmit={(event: FormEvent) => { event.preventDefault(); void load(); }}>
        <input type="password" value={token} onChange={(event) => setToken(event.target.value)} aria-label="Admin token" placeholder="ADMIN_TOKEN from your .env"
          className="min-w-0 flex-1 rounded-full border border-line bg-surface px-4 py-2" />
        <button className="button" disabled={!token.trim()}>Open</button>
      </form>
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
              <div className="flex gap-2">
                <button className="button" disabled={!image.viewable} onClick={() => act(`/v1/admin/media/${image.id}`, { action: "approve" })}>Approve</button>
                <button className="button-quiet text-danger" onClick={() => act(`/v1/admin/media/${image.id}`, { action: "reject" })}>Reject post</button>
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
                <div className="flex gap-2">
                  <button className="button" onClick={() => act("/v1/admin/decisions", { ...target, action: "remove" })}>Remove</button>
                  <button className="button-quiet" onClick={() => act("/v1/admin/decisions", { ...target, action: "dismiss" })}>Dismiss</button>
                </div>
              </article>
            );
          })}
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
