"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { isOptedIn, setOptedIn } from "@/shared/api-client";

/** An explicit choice before anything sensitive is even requested. It is not age verification. */
export function AgeGate({ children }: { children: ReactNode }) {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => setAllowed(isOptedIn()), []);

  function choose(value: boolean) {
    setOptedIn(value);
    setAllowed(value);
  }

  if (allowed === null) return null;
  if (!allowed) {
    return (
      <div className="panel mx-auto mt-10 max-w-md text-center">
        <p className="mx-auto w-fit rounded-full border border-danger px-3 font-mono text-sm text-danger">18+</p>
        <h1 className="mt-3 font-head text-xl font-bold">Sensitive content ahead</h1>
        <p className="mt-2 text-sm text-muted">
          This section may contain adult themes. Images stay blurred until you choose to see them. Continue only if you are 18 or
          older and want to see it.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/" className="button-quiet inline-flex items-center">Go back</Link>
          <button className="button" onClick={() => choose(true)}>I am 18 or older. Show it</button>
        </div>
      </div>
    );
  }
  return (
    <>
      <p className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>Never share anyone’s private images, or anything involving minors. Report it at once.</span>
        <button className="button-quiet" onClick={() => choose(false)}>Turn off</button>
      </p>
      {children}
    </>
  );
}
