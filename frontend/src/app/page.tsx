"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Feed } from "@/features/posts/Feed";

function Home() {
  // "Write a post" in the sidebar links to /?write to focus the composer.
  return <Feed sort="latest" write={useSearchParams().has("write")} />;
}

export default function Page() {
  return <Suspense><Home /></Suspense>;
}
