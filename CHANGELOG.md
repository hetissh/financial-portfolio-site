# Changelog

Project status, decisions and next steps, newest first. Detailed test evidence is in
`docs/qa-evidence/SHOWCASE_NOTES.md`.

## Current state

- The navy stage redesign is live in code for the public site and the admin.
- Every push to `develop` runs the GitHub checks and, if they pass, deploys the Cloudflare
  site through the `cloudflare-preview` environment.
- The production release checks still need a published note and a production `SITE_URL`.

### Open items

- The home page's example workbook no longer says its figures are examples, and the site has
  no general "not investment advice" line. Decide whether to add short labels.
- The sources of the sign-in painting and of the School of Athens photograph are not recorded;
  confirm them before a production release.

### Next steps

1. Confirm the deployment from `develop`.
2. Integrate LinkedIn sign-in and posting (`plans/LINKEDIN_INTEGRATION.md`). The OAuth client,
   its tests and migration `0002_linkedin_oauth.sql` exist locally and are not committed yet.

## 25 December 2026: permanent admin accounts

**What changed and why.** Requested by the owner now that the live admin signs in through
Cloudflare Access.

- Both admin accounts are permanent. Remove access is gone, and the server refuses it too.
- Each admin can change only their own name and email. The server refuses changes to the other
  account.
- The "Your sign-in details" and picture cards are gone from the Admins page.
- The admin test that expected the removed card was dropped; `web/tests/admin/accounts.spec.ts`
  covers the new rules.
- Home: the caption under the Credentials still life is gone. `web/THIRD_PARTY_NOTICES.md` still
  credits Dürer.

## 24 December 2026: full-window pages, matching covers and smooth scrolling

**What changed and why.** Requested by the owner after reviewing the live design.

- Home: each section fills one window on wide screens; Credentials shares the last one with the
  contact band and footer. The floating data cards are gone. The Death of Socrates painting covers
  its whole panel, and the admin's Home page card has optional Painting heading and Painting text,
  which fade in over it in the title's style.
- Notes open on a wide drawing of their card's own scene, fading into the navy behind the title.
- The research index and 404 page open on full-window stages, and art resolves out of pixel blocks.
- Mouse-wheel scrolling glides on public pages (Lenis 1.3.23, MIT). Touch and reduced motion stay
  native.
- Phones: paintings are drawn at whole screen pixels, which removes the bands on screens with a
  fractional pixel ratio, and the workbook lies flat.

**Main files.** `web/src/app/stage.css`, `web/src/components/HomeModel.tsx`, `ResearchArt.tsx`,
`SmoothScroll.tsx`, `web/scripts/generate-note-banners.mjs` and `ProfileEditor.tsx`.

**Open.** LinkedIn sign-in and posting is on `feat/linkedin-integration` and not part of this.

## 23 December 2026: link preview

**What happened.** Shared links still showed the old light design. The preview picture was a
fixed file with the title drawn into it, and "Finance & research" in the page title was fixed
text, so neither followed profile edits.

**Fix.** The picture is now the School of Athens hero art with no words, under a new name
(`share-card.png`) because messaging apps cache previews by address. The page title uses the
saved Role; the title and description already came from the saved profile.

**Open.** Apps such as WhatsApp may show a saved copy of the old preview for a while.

## 23 December 2026: live admin crash

**What happened.** After the redesign, `/admin/` on the live site failed with React error 130.
The page heading used parts attached to a component (`AdminPageHead.Title`). The Cloudflare
build wraps server components that import CSS, and the wrapper loses those parts. The Admins
page used the same pattern. The admin browser tests run the Next.js build, so they passed.

**Fix.** The heading parts are now separate exports. `web/tests/unit/server-components.test.ts`
rejects the old pattern.

**Verification.** 254 unit tests, type checks, lint and the Cloudflare build passed, and the
built bundle no longer renders attached parts. See the QA evidence for the admin browser run.

**Open.** No browser test covers the signed-in admin on the Cloudflare build.

## 23 December 2026: browser tab icon

**What changed and why.** Some browsers kept showing the tab icon from before the redesign,
because the new blue badge reused its file name. The icon is now `logo-badge.png`, so browsers
fetch it again. The artwork is unchanged.

**Also.** The live admin login is Cloudflare's own page. Its background is now the site navy,
set in the Cloudflare Zero Trust settings rather than in this repository. The designed sign-in
page appears only in local admin mode.

**Verification.** 253 unit tests, type checks and lint passed, and the local site served the
same badge under the new name. Browser tests and builds were left to the GitHub checks.

## 23 December 2026: heading font on the live site

**What changed and why.** Headings showed in a sans face on Cloudflare. Vinext ends every
`next/font` variable with `sans-serif`, so the serif stack, built from two of those variables,
stopped at the first one. Instrument Serif is now declared in `theme.css` and served from
`web/public/fonts/`, which both builds treat the same way.

**Verification.** Rendered headings with the Cloudflare build's own CSS and files: Chromium
reported Instrument Serif, and Helvetica for the old stack. `web/tests/unit/fonts.test.ts`
guards the stack. 253 unit tests and the public browser tests passed (68 passed, 7 skipped).

## 23 December 2026: full painting on the home stage

**What changed and why.** The home background now shows the whole School of Athens, dithered
from a photograph the owner supplied, instead of the middle strip in the design export. The
title again spreads and fades as the page scrolls away; the picture itself stays fixed.

**Main files.** `web/scripts/generate-hero-art.mjs`, `web/src/components/HeroStage.tsx`,
`web/src/components/HomeHero.tsx` and `web/src/app/stage.css`.

**Also.** Matched `auth.spec.ts` to the current admin pages and removed timing assumptions
from the certification, profile and browser-history tests.

**Verification.** 251 unit tests passed. The public browser tests passed in Chromium, WebKit
and mobile WebKit (68 passed, 7 skipped).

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
admin browser tests passed except for two in `auth.spec.ts`, which were fixed afterwards.
