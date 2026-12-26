import { IdentityCard } from "@/features/identity/IdentityCard";
import { StatusCard } from "@/features/health/StatusCard";

export default function Home() {
  return (
    <main className="mx-auto max-w-xl space-y-6 px-4 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Anonymous</h1>
      <p className="opacity-70">No account needed. Posting arrives in a later phase.</p>
      <StatusCard />
      <IdentityCard />
    </main>
  );
}
