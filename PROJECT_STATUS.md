# Status

## Built

Anonymous identity, posts, replies (threads up to 50 levels), likes with live totals, feeds (latest and popular, general and 18+), reports with a distinct-reporter hide threshold, strikes, manual pauses and appeals, admin sign-in, audit log, alerts, the multi-tab admin desk, site announcements, image checks with spoiler flags, Rules page, About page.

## Known gaps

- Image thresholds are not calibrated against a lawful test set.
- Known-abuse hash matching is not built.
- No complaint contact is published.
- "Liked" filters only the posts already loaded.
- Rate limits live in memory, so only one API instance is safe.
- The authenticator secret is stored unencrypted in the database.
- Clearing cookies gives a new identity, so strikes can be evaded.

## Next

Calibrate moderation thresholds and add known-abuse hash matching before a real launch.
