const sections = [
  { title: "Who this is for", items: ["A study project for college use. You must be 18 or older."] },
  {
    title: "Do not post",
    items: [
      "Anything sexual involving a child. It is removed and may be reported to the authorities.",
      "Private or intimate images or details of anyone without their consent.",
      "Harassment, threats, hate, or naming someone in order to shame them.",
      "Impersonation, scams, spam, or anything illegal in India.",
    ],
  },
  {
    title: "What happens if you do",
    items: [
      "A moderator can remove the content and add a strike. Repeated strikes pause posting. You can appeal each strike once.",
      "Removed content is kept, restricted, for 180 days and then erased.",
    ],
  },
  {
    title: "What we store",
    items: [
      "No name, email or phone number. A cookie, created when you first write, links your posts in our database. It lasts 90 days from your last visit.",
      "A scrambled form of your network address, for abuse checks, deleted after about 30 days.",
      "Your posts, replies, likes and reports. Hosting providers may also log your address, and we may have to answer lawful requests.",
    ],
  },
];

export default function Page() {
  return (
    <div className="space-y-5">
      <header className="card pb-4">
        <h1 className="font-head text-2xl font-bold tracking-tight">Rules and privacy</h1>
      </header>
      {sections.map((section) => (
        <section key={section.title} className="panel space-y-2">
          <h2 className="font-head font-bold">{section.title}</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {section.items.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      ))}
      <section className="panel space-y-2">
        <h2 className="font-head font-bold">Reporting</h2>
        <p className="text-sm text-muted">Use the flag on a post or reply. A moderator will look at it.</p>
      </section>
    </div>
  );
}
