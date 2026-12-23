# Changelog

Project status, decisions and next steps, newest first. Detailed test evidence is in
`docs/qa-evidence/SHOWCASE_NOTES.md`.

## Current state

- The navy stage redesign is live in code for the public site and the admin.
- Every push to `develop` runs the GitHub checks and, if they pass, deploys the Cloudflare
  site through the `cloudflare-preview` environment.
- The production release checks still need a published note and a production `SITE_URL`.

### Open items

- `web/tests/admin/auth.spec.ts` still expects a "Two accounts." heading (now "Admins") and,
  on phones, presses Sign out without opening the menu. The admin test step fails until both
  are updated, and the deployment waits for that step.
- The home page's example workbook no longer says its figures are examples, and the site has
  no general "not investment advice" line. Decide whether to add short labels.
- The source and licence of the sign-in painting are not recorded; confirm them before a
  production release.

### Next steps

1. Update the two assertions in `auth.spec.ts`, then confirm the deployment.
2. Integrate LinkedIn sign-in and posting (`plans/LINKEDIN_INTEGRATION.md`). The OAuth client,
   its tests and migration `0002_linkedin_oauth.sql` exist locally and are not committed yet.

## 23 December 2026: navy stage redesign

**What changed and why.** Applied the updated design boards to the public site and the admin.

- Public pages open on a navy one-bit stage and join paper sections through dithered seams.
  Navigation is a floating capsule with a Pause motion switch.
- Home: a full-window stage whose picture stays fixed while its edges animate, an example
  model with a discount-rate slider, ticket cards and a credentials ledger.
- Research index: a wall of notes that loops endlessly, then filters, search with highlights
  and card or list views. Notes and the 404 page follow the new boards.
- Admin: navy header, page titles and sign-in, a release progress ring, home-page switches,
  section dragging and an optional opening line for notes.
- Includes the 22 December admin rebuild, which had not been committed.

**Main files.** `web/src/app/stage.css`, `web/src/app/working-papers.css`,
`web/src/components/`, `web/src/components/admin/`, `web/src/lib/motion.ts`,
`web/src/lib/reading-time.ts` and `web/src/lib/content-schema.ts`.

**Decisions and deviations.**

- Removed at the owner's request after review: bracketed labels, the methodology drawer, the
  page map, the "Inside the model" text and the note wall's arrows.
- The design's "Mark done" release buttons were not built, because release checks are
  calculated from real content.
- `question` (the opening line) may now be empty. Existing notes are unaffected.
- The email row still opens the mail app and also copies the address.

**Verification.** Lint, type checks, 251 unit tests and the public browser tests passed. The
admin browser tests pass except for the two `auth.spec.ts` items above.
