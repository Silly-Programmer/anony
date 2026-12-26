import Link from "next/link";

export function RightRail() {
  return (
    <aside className="sticky top-0 hidden w-(--rail) shrink-0 self-start space-y-5 px-(--gutter) pt-5 lg:block">
      <section className="panel">
        <h2 className="font-head font-bold">How Chalk works</h2>
        <p className="mt-3 text-sm text-muted">No accounts and no usernames. Anyone can read, post, reply and like. Report anything that shouldn’t be here.</p>
      </section>
      <section className="panel">
        <h2 className="font-head font-bold">Go to</h2>
        <div className="mt-3 flex flex-wrap gap-2 font-mono text-xs">
          {[["/", "#latest"], ["/popular", "#popular"], ["/about", "#privacy"]].map(([href, label]) => (
            <Link key={href} href={href} className="rounded-full border border-line bg-bg px-3 py-1">{label}</Link>
          ))}
        </div>
      </section>
    </aside>
  );
}
