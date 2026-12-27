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
    </div>
  );
}
