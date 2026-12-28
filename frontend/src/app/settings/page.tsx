import Link from "next/link";
import { HiddenPosts } from "@/features/posts/HiddenPosts";
import { IdentityCard } from "@/features/identity/IdentityCard";
import { Appearance } from "@/features/theme/Appearance";

export default function Page() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
      <Appearance />
      <IdentityCard />
      <HiddenPosts />
      <p className="pt-4 text-center">
        <Link href="/admin" className="inline-flex min-h-11 items-center text-sm text-muted underline hover:text-text">Admin sign in</Link>
      </p>
    </div>
  );
}
