"use client";

import { useEffect, useState } from "react";
import { ApiError, apiGet, apiSend } from "@/shared/api-client";

interface Identity {
  identified: boolean;
  expires_at: string | null;
}

const button = "button-quiet mt-3";

export function IdentityCard() {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(request: () => Promise<Identity>) {
    setBusy(true);
    setProblem("");
    try {
      setIdentity(await request());
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : "The server is not reachable right now.");
    }
    setBusy(false);
  }

  useEffect(() => {
    void run(() => apiGet<Identity>("/v1/identity"));
  }, []);

  return (
    <section className="rounded-(--radius) border border-line bg-surface p-4">
      <h2 className="font-medium">Your anonymous identity</h2>
      {identity && (
        <p role="status" className="mt-1 text-sm opacity-70">
          {identity.identified
            ? `This browser has an identity until ${new Date(identity.expires_at!).toLocaleDateString()}. Using the site renews it.`
            : "You have no identity. One is created only when you first post, reply or like."}
        </p>
      )}
      {identity && !identity.identified && (
        <button disabled={busy} className={button} onClick={() => run(() => apiSend<Identity>("POST", "/v1/identity"))}>
          Create one now (for testing)
        </button>
      )}
      {identity?.identified && (
        <>
          <p className="mt-2 text-sm opacity-70">
            Forgetting it means you can no longer delete posts made with it. It does not make past activity untraceable.
          </p>
          <button disabled={busy} className={button} onClick={() => run(() => apiSend<Identity>("DELETE", "/v1/identity"))}>
            Forget me
          </button>
        </>
      )}
      {problem && <p role="alert" className="mt-2 text-sm">{problem}</p>}
    </section>
  );
}
