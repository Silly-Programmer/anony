import Link from "next/link";

export default function Page() {
  return (
    <div className="space-y-5">
      <header className="card pb-4">
        <h1 className="font-head text-2xl font-bold tracking-tight">About</h1>
        <p className="mt-1 text-sm text-muted">A social network without accounts.</p>
      </header>

      <section className="panel space-y-2">
        <h2 className="font-head font-bold">How it works</h2>
        <p className="text-sm text-muted">
          Anyone can read. To post, reply or like, this browser gets an anonymous cookie the first time you
          write something. There is no name, email or password — and no profile to fill in.
        </p>
        <p className="text-sm text-muted">
          Your posts keep working even if you clear the cookie, but you will no longer be able to delete
          them. You can forget your identity at any time in{" "}
          <Link href="/settings" className="text-accent underline">Settings</Link>.
        </p>
      </section>

      <section className="panel space-y-2">
        <h2 className="font-head font-bold">What "anonymous" means</h2>
        <p className="text-sm text-muted">
          It means no name, email or phone. It does not mean untraceable. Hosting providers see IP
          addresses, and one cookie links your posts inside our database. Authorities can lawfully demand
          data, and writing style or images can identify someone.
        </p>
      </section>

      <section className="panel space-y-2">
        <h2 className="font-head font-bold">Images</h2>
        <p className="text-sm text-muted">
          Images are checked automatically before anyone else can see them. A picture that looks explicit
          is blocked; a suggestive one moves its post to the 18+ section. The original file, including
          location data, is deleted once the check finishes.
        </p>
        <p className="text-sm text-muted">
          The check is a classifier, not a person. It makes mistakes. If something slips through, report it.
        </p>
      </section>

      <section className="panel space-y-2">
        <h2 className="font-head font-bold">The 18+ section</h2>
        <p className="text-sm text-muted">
          Sensitive posts live in a separate feed and are never shown in the general one. Opening it asks
          you to confirm you are 18 or older — that is a self-declaration, not age verification. Images
          stay blurred until you choose to see them.
        </p>
      </section>

      <section className="panel space-y-2">
        <h2 className="font-head font-bold">Rules and reporting</h2>
        <p className="text-sm"><Link href="/rules" className="text-accent underline">Full rules and privacy</Link></p>
        <p className="text-sm text-muted">
          Never share anyone's private images, or anything involving minors. Report it at once — those
          reports jump the queue and hide the content until a moderator looks.
        </p>
        <p className="text-sm text-muted">
          Repeated broken rules lead to warnings, then a pause on posting. You can appeal a strike from
          the notice shown on the site.
        </p>
      </section>

      <section className="panel space-y-2">
        <h2 className="font-head font-bold">Drafts</h2>
        <p className="text-sm text-muted">
          Unsent text is kept in this browser only. It is never sent to the server until you press Post.
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link href="/" className="button-quiet inline-flex items-center">Go home</Link>
        <Link href="/settings" className="button-quiet inline-flex items-center">Settings</Link>
      </div>
    </div>
  );
}