# Project status (27 December 2026)

## Completed
- Phases 0 to 4. Phase 5, and Phase 6 with a user-experience pass: **awaiting approval.**
- UX: drafts, upload on selection with progress and retry, drag and paste, pop-up composer, error, offline and loading states, automatic loading of older posts, kept scroll position.
- Phase 6: strikes, pauses, appeals, admin sign-in with TOTP, audit log, 180-day preservation.

## Known issues
- Thresholds are uncalibrated. The API uses about 430 MB with the model loaded.
- Chosen images are not part of a saved draft.
- Rate limits are in memory. No Content Security Policy, no linter.

## Next step
Try Phase 6 with real services, then Phase 7.
