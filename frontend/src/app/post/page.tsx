import { Suspense } from "react";
import { PostPage } from "@/features/posts/PostPage";

export default function Page() {
  return <Suspense><PostPage /></Suspense>;
}
