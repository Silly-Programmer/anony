# Status (27 December 2026)

## Built
Anonymous identity, posts, replies, likes, feeds, reports, strikes and appeals, admin sign-in, audit log, alerts, image checks (development only), Rules page.

## Not done
- Not deployed yet.
- No automated tests (removed by choice).
- Image thresholds not calibrated; uploads and 18+ stay off in production.
- No complaint contact published.
- "Liked" filters only the posts already loaded.
- Closing the composer keeps image previews in memory until reload.
- The paused-visitor check still sits in `app.ts`.

## Next
Deploy the text-only version and check it by hand.
