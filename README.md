# Anonymous (Chalk)

A social network without accounts, built as a college study project. Text posts with formatting, threaded replies, likes, random names, reports, strikes and appeals, an admin desk, and an 18+ section. Images are checked by a local classifier before they are shown.

## Run it

Needs Node 22.18 or newer and a PostgreSQL database (Neon works). Images also need a private S3-compatible bucket.

```bash
npm run setup     # installs packages, creates .env, fills IDENTITY_SECRET
# put DATABASE_URL (and the three S3_ values) in .env
npm run dev       # API and website together
```

Open http://localhost:3000. Migrations run by themselves in development. To run without a bucket, add `APP__UPLOADS__ENABLED=false` to `.env`.

## Admin

```bash
npm run admin:create --prefix backend -- yourname
```

It asks for a password (12+ characters) and prints a key for an authenticator app. Sign in at `/admin`. Run it again to reset either one.

## Checks

There are no automated tests. Before pushing:

```bash
npm run typecheck --prefix backend
npm run typecheck --prefix frontend
```

Then try by hand: post, reply, like, report, remove with a strike, appeal, and admin sign-in.

## Where things are

| To change | Look in |
|---|---|
| Limits and feature switches | `config/*.toml`, or `APP__SECTION__KEY` in `.env` |
| A backend feature | `backend/src/features/<name>/` |
| A website feature | `frontend/src/features/<name>/` |
| Colours and fonts | `frontend/src/theme/theme.ts` |
| Rules page text | `frontend/src/app/rules/page.tsx` |
| Text formatting | `frontend/src/shared/richtext/` |
| Random names | `backend/src/features/posts/names.ts` |

## Formatting in posts

`**bold**` `*italic*` `__underline__` `~~strike~~` `||spoiler||` `==highlight==` `^superscript^` ```code```, `# heading`, `> quote`, `- list`, `1. list`, code blocks, `---` and `[text](https://…)`.

More: [API](API.md) · [Architecture](ARCHITECTURE.md) · [Database](DATABASE.md) · [Deployment](DEPLOYMENT.md) · [Status](PROJECT_STATUS.md)
