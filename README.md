# Anonymous

A social network without accounts: formatted text posts with images, replies, likes, random names, an 18+ section, automatic image checks and a review page.

## Run it

Needs Node 22.18 or newer, a Neon database and a private S3-compatible bucket (such as Tigris). No Docker, no Rust.

```bash
npm run setup     # installs packages, creates .env and fills the secrets
# now put DATABASE_URL and the three S3_ values in .env
npm run check     # loads the image model and confirms it works
npm run dev       # API (with image checks) and website together
```

Open http://localhost:3000 (not `127.0.0.1`, which the API refuses for writes). Database migrations run by themselves in development.

- `S3_BUCKET_URL` is the bucket's full address, such as `https://your-bucket.t3.storage.dev`. No CORS rules are needed.
- To run without images, set `APP__UPLOADS__ENABLED=false` in `.env`.

## Formatting

`**bold**` `*italic*` `__underline__` `~~strike~~` `||spoiler||` `==highlight==` `^superscript^` `` `code` ``, `# heading`, `> quote`, `- list`, `1. list`, ``` code blocks, `---`, `[text](https://…)`. The toolbar types these for you; Ctrl+B, I and U work too.

## Images

Images sort themselves. The model (NSFWJS, inside the npm package) scores two things: `explicit` (nudity or sex) and `adult` (explicit plus suggestive).

| Score | Result |
|---|---|
| `explicit` above 0.6 | not published anywhere |
| otherwise `adult` above 0.5 | post goes to the 18+ section |
| otherwise | stays where it was posted |

Change `block_above` and `adult_above` in `config/default.toml`. To check them, run `npm run calibrate --prefix backend -- ../testset` on your own lawful test images. Only images that fail to process are held for you. Set `nsfw_images_need_review = true` to approve every 18+ image yourself.

Uploads and the 18+ section are refused in production until known-abuse hash matching exists (SECURITY.md).

## Test it

```bash
npm test                                   # database tests are skipped
cd backend && TEST_DATABASE_URL=... npm test
cd frontend && npm run typecheck && npm run build
```

Use a separate, empty database (a Neon branch works) for `TEST_DATABASE_URL`: **the tests erase it**.

## Where things are

| To change | Look in |
|---|---|
| Ordinary settings | `config/*.toml`, or `APP__SECTION__KEY` in `.env` |
| A backend feature | `backend/src/features/<name>/` |
| Image rules | `backend/src/features/moderation/policy.ts` |
| Random names | `backend/src/features/posts/names.ts` |
| The model and image processing | `backend/src/features/moderation/engine/` |
| Website features | `frontend/src/features/<name>/` |
| Text formatting | `frontend/src/shared/richtext/` |
| Colours and fonts | `frontend/src/theme/theme.ts` |

## Admin sign-in (replaces ADMIN_TOKEN)

```bash
npm install --prefix backend
npm run admin:create --prefix backend -- yourname
```

It reads `DATABASE_URL` from `.env`, asks for a password (12+ characters) and prints a key for an authenticator app. Then start the app and sign in at `/admin`. Run it again to reset a password or a lost authenticator. Any `ADMIN_TOKEN` in `.env` can be deleted.
