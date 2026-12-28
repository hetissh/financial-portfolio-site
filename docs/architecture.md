# Architecture

This describes the implemented repository as of 28 December 2026. The decision
history is in [decisions.md](decisions.md); release and recovery procedures are in
[release.md](release.md).

## System and runtime boundaries

The public product is a finance/research portfolio rendered by Next.js App Router
as a static export. The export contains a home page, research index, article pages,
assets, metadata, discovery files, and a 404 page. It has no public application
server, account system, database, queue, or financial-data feed.

A separate admin mode provides `/admin`, `/admin/home/`, sign-in, recovery, and file-backed API
routes for editing homepage copy, profile, research, ordering, images, and workbooks. Local
development uses `PORTFOLIO_ADMIN=1` via `npm run admin` on `127.0.0.1`;
`build:admin` and `start:admin` produce a server build that can serve visitors
and authenticated admins on one origin. `.admin.ts`/`.admin.tsx` route extensions
keep these routes out of the public static export. Admin mode uses a separate
`.next-admin` build directory and TypeScript configuration. The static export
cannot save content or use admin credentials.

The combined cloud mode (`PORTFOLIO_DATA_SOURCE=cloudflare`) runs only on
Cloudflare Workers (`build:vinext`), because it depends on Worker bindings.
Cloudflare D1 (`financial-portfolio-site-db`, binding `DB`) owns profile,
research, notebook order, trash, and the two fixed admin slots. The private R2
bucket (`PRIVATE_BUCKET`) owns uploaded images, workbooks, résumés, and
certification PDFs; the public R2 bucket (`PUBLIC_BUCKET`) holds manual public
downloads. Clerk (`finance-portfolio`, email-code or Google sign-in with restricted sign-ups)
authenticates cloud admins; the app has no cloud passwords or recovery links. Visitor pages read
the approved profile and published research at request time. D1 has no
row-level security, so `web/src/lib/cloud/reader.ts` and `portfolio.ts` filter
unpublished notes and placeholder profiles in code. Managed public media is
served through routes that verify a current visible reference; manual public
downloads are served from `PUBLIC_MEDIA_ORIGIN` (the public bucket's custom
domain) when set, otherwise through the Worker's `/media/files/` route.
`web/cloudflare/migrations/0001_init.sql` defines the schema;
`cloudflare:export` writes a D1 seed and object bundle from local content.
The migration from Supabase was carried out on 21 December 2026: the schema,
one profile, three sample notes, and eleven private objects were loaded and
checksum-verified. The Access application, custom domains, admin email binding,
and hosted behavior remain unverified, so cloud mode is not yet the public
release.

| Area | Main paths | Responsibility |
| --- | --- | --- |
| Public pages | `web/src/app/`, `web/src/components/` | Render profile, research, navigation, attachments, and covers |
| Admin UI and API | `web/src/app/admin/`, `web/src/components/admin/` | Local forms, previews, ordering, uploads, and route handlers |
| Content contract | `web/src/lib/content-schema.ts`, `content.ts`, `research-order.ts`, `workbook-preview.ts` | Validate, load, filter, and order content and saved workbook previews |
| Admin persistence | `web/src/lib/admin/` | Guard sessions and requests; validate and write JSON; process images and workbooks |
| Admin identity | `web/src/lib/admin/auth-store.ts`, `web/.admin-data/auth.json` or `PORTFOLIO_AUTH_FILE`; cloud: `web/src/lib/cloud/clerk.ts`, `admins.ts`, `web/src/lib/admin/page-auth.ts` | Local: two fixed account IDs, password hashes, sessions, reset and email-change tokens, attempts and audit events. Cloud: verifies the Clerk session JWT, checks the verified primary email, and maps it to an active D1 slot |
| Agent access (MCP) | `web/src/lib/mcp/`, `web/src/app/mcp/`, `web/src/app/.well-known/`, `web/src/app/admin/connect/` | MCP tools over the admin content store, and the OAuth sign-in that lets an admin approve an agent |
| Cloud persistence | `web/src/lib/cloud/`, `web/cloudflare/migrations/` | D1 content store with version checks, R2 object storage, public reader, and media URL resolution |
| Source content | `web/src/content/` | Profile, notes, saved order, private image originals/crops, and workbook sources |
| Export preparation | `web/scripts/` | Validate content and generate public assets, discovery files, and static build |
| Tests | `web/tests/unit/`, `web/tests/e2e/`, `web/tests/admin/` | Unit, public export, and isolated admin browser checks |
| Operations | `docs/release.md`, `.github/workflows/ci.yml`, `web/cloudflare.config.ts` | Release requirements, verification, Cloudflare Worker preview deployment |

## Content ownership and identifiers

`web/src/content/profile.json` is the profile source of truth. Each note is a
JSON file under `web/src/content/research/`; its `id` and `slug` must be unique.
The slug names its file and public `/research/<slug>/` route. `id` identifies it
inside the admin, saved notebook order, and related workflows. The optional
`research-order.json` stores note IDs; missing/new entries fall back to
`featuredOrder`, date, then ID. Drafts never render publicly. Preview renders
`sample` and `published` notes; production renders only `published` notes.
The optional profile `logo` field chooses the emblem inside the header badge and
browser icon. The badge is one inline SVG (blue tile, grey shield, navy rim;
geometry in `lib/monogram-icon.ts`): absent or `mark` draws the A⁽ⁿ⁾ outline from
`lib/logo-mark.json` (via `lib/logo-mark.ts`), and `monogram` draws the saved
initials. Root metadata builds the SVG tab icon from that choice, so it updates
on the combined server after a profile save and on static export when the site
is rebuilt. The default mark's tab icon (`public/images/brand/logo-badge.png`)
and `public/favicon.ico` are static renders of the badge, produced by
`npx tsx scripts/generate-brand-icons.ts`; the favicon does not follow the
saved choice.
The optional `portfolioTitle`, `researchLead`, and `researchAccent` profile
fields control the home hero title and the introduction under Selected
research. Existing profiles fall back to `displayName` and the default research
lines. The optional `modelHeading` and `modelText` fade in over the painting above
the example model; without them the painting stands alone. `role` appears under the hero title, and the existing `intro` is the hero
description and search description. `/admin/home/` and `/admin/profile/` render
the same merged "Homepage and profile" editor (`ProfileEditorPage` →
`ProfileEditor`), which saves the whole draft through the same validated,
versioned profile API; the Homepage route only marks its nav item and moves
focus to the Home page card. Fields the site does not show (Name, the About
section and the long Contact heading) stay editable in a closed "Saved for
later" card so they keep round-tripping. Its Release card holds "Approved for
release" with copy chosen from the runtime (`SITE_MODE` locally; the Cloudflare
site always reads as production and refuses an unapproved profile). The legacy
`headline` fields remain in JSON for compatibility but are no longer shown
in the home hero.
Profile contact links and the optional contact email render in a compact
contact section after page content. Its line under "Get in touch" is the saved
`contact.intro` (at most 200 characters; empty is allowed) or, when empty or
absent, the design sentence `contactIntroFallback` in `lib/profile-sections.ts`,
which is also the editor's default. The home page renders a separate
credentials section after selected research, containing only the visible
résumé and certifications.
Legacy profiles parse with an empty certification list and a hidden résumé.
Admin Profile saves these fields through the existing validated, versioned
profile API. The authenticated résumé upload route accepts bounded PDFs into
private `src/content/resumes/` and serves their preview only to an admin.
Saving a visible résumé copies its source to the generated
`public/downloads/resumes/` directory; hiding or removing it removes the public
copy. Certification PDFs use the same private-source and visible-copy rule under
`src/content/certifications/` and `public/downloads/certifications/`. The static build runs these selection steps before export. Existing
manual public résumé paths remain valid. Content backups include the private
sources; deployment must retain them with the profile content.
The three reserved QA notes have IDs `qa-formatting`, `qa-images`, and
`qa-workflow`; the root `AGENTS.md` governs their maintenance. Preserve all
other notes and uploaded assets when updating them.

Images under `src/content/images/`, workbooks under
`src/content/workbooks/`, uploaded résumés under `src/content/resumes/`, and
certification PDFs under `src/content/certifications/`
are private source files. UUIDs link attachments or
rich content to these files. The asset generators own only
`public/images/covers/`, `public/images/articles/`,
`public/downloads/workbooks/`, `public/downloads/resumes/`, and
`public/downloads/certifications/`; they rebuild those directories from assets used
by notes visible in the current mode. Unattached and draft sources remain local.
`public/` also holds directly served site assets and manually supplied
downloads. Do not use generated output as the source of truth.

## Main flows

The server-rendered `HomeHero` sets the title and role over a full-bleed School
of Athens band: a 10-frame CSS sprite that plays twice (4 s, within WCAG 2.2.2)
and then holds its first frame, and stays still under reduced motion. Each
viewport preloads only its own sprite with a media-scoped `<link rel="preload">`.
Titles over 24 characters are set smaller. Below the band, the intro row holds
the lede, calls to action, the art credit and up to four visible notes in
publication-date order, with numbers resolved from the saved notebook order.
`HomeModel` is a small client component that shows a fictional five-year
discounted-cash-flow workbook with DCF, Inputs and Sensitivity sheets (WAI-ARIA
tabs). The fixed cash flows and exact NPV maths live in `lib/home-model.ts`. A
discount-rate slider (10 to 14% in half points) recalculates every sheet;
Recalculate replays a row-by-row reveal, which also plays once when the model
first scrolls into view. Server and
no-script renders show the complete DCF sheet. The example is independent of
attached workbooks, whose previews still show cached values. Selected research
shows ticket cards, one per row, and at most three notes
(`lib/home-selection.ts`): those ticked for the home page (`featuredOrder`), or
the first three in notebook order when none are. Stored content that ticks more
than three still loads and validates; the three with the lowest `featuredOrder`
are shown. Credentials show the still
life beside the visible résumé and certification rows, with a native disclosure
for longer certification lists. The optional `profile.resumeUpdatedAt` date is
stamped with the editor's local date when a résumé is uploaded in admin,
editable there, dropped when the résumé is removed, and shown in the ledger as "Mon YYYY"
in the Issued column; profiles without it leave that column empty. It is part of the profile JSON in
both the local file and D1, so it needs no migration and older backups restore
unchanged.

The archive server renders the cards and provides searchable metadata for
visitor-visible notes to `ResearchArchive`. Category, search, and view choices
are local to the browser. The archive loads without JavaScript, and its results
remain in saved notebook order. Both a public note and its saved admin preview
render through `ResearchArticle`. The article places the table of contents
alongside the reading column on desktop, in a disclosure on phones, and links
to attachments and sources where present. The contents are the `ArticleContents`
client island: the server HTML marks the first section current, and after
hydration a throttled scroll listener moves `aria-current="location"` to the
section being read (the links work without JavaScript). An uploaded Excel
attachment renders open, as a `WorkbookViewer` window with sheet tabs, an fx
formula bar and a real table; the first row is styled as headings and a closing
"Total" row is highlighted, derived from the preview values in
`lib/workbook-view.ts`. `WorkbookPanel` adds Download workbook and an Expand
toggle that widens the reading column on desktop. Hosted Google/Microsoft
embeds use the same window frame.

A note's optional `cover` is either a one-bit scene (`{ type: 'scene', scene }`)
or an image (`{ type: 'image', imageId | unsplash, crop?, dither? }`).
`ResearchArt` renders it on every surface: the nine scene bitmaps in
`public/images/working-papers/scenes/` (catalogue in `lib/artwork.ts`) are
scaled by whole numbers only, 2x in cards and 1x in thumbnails, through a
container query. A note without a cover shows its numbered tile, labelled
"No cover image" on public cards only. The note band (`surface="band"`) shows
a 720x180 drawing of the same scene from `note-banners/` (redrawn by
`scripts/generate-note-banners.mjs`), the image cover, or the shared
`note-banner.png` when the note has no cover. An image cover's
optional dither (`enabled`, `brightness`, `contrast`) is applied in the browser
by the `DitheredImage` client component, because the Worker has no image
runtime: it reads the image's pixels on a canvas (`crossOrigin="anonymous"`, so
Unsplash's CORS headers allow it), reduces them with its own box filter to a
fixed grid (180x112 for cards, 720x180 for the band) and Atkinson-dithers them
in ink and paper (`lib/dither.ts`). The same input and settings give the same
pixels in every browser, and the admin preview uses the same code. Without
JavaScript, or if the pixels cannot be read, the plain image stays in the same
fixed box. Theme drawings, Hero Patterns and generated word covers were
removed. Older notes, D1 rows and backups may still hold them, so
`researchSchema` replaces any legacy cover on read with
`suggestedScene(category, noteNumber)` (a keyword map, else rotation by number).
A single record cannot see its notebook position, so the schema first uses a
stable hash of the id; the public and admin collection readers then re-suggest
those covers by the note's displayed number (`suggestLegacyCovers`), which is
also the number the admin picker's "Suggested" caption uses. Stored data is not
rewritten; the next admin save writes the new shape. New notes start with the
scene suggested for their category until the author picks artwork.

`working-papers.css` holds the shared public controls, the archive and the article
body; `stage.css` holds the page openings and chrome. Every public page opens on a
navy stage with one-bit art and joins paper sections through a dithered `.seam`.
`SiteHeader` renders the capsule navigation in a sticky, zero-height dock.
Phones keep the badge, Research and the motion switch in the capsule, plus Admin
on the combined site.
The navy contact band appears when contact information is available; its email row
is a mailto link that also copies the address. The footer shares the navy and
fills the rest of short pages. The design illustrations in
`public/images/working-papers/` are static site assets separate from uploaded
content and generated media.

Motion is decoration over server-rendered HTML. `lib/motion.ts` owns reduced
motion, the Pause motion choice (localStorage `fp-motion`, applied as
`html[data-motion='paused']`) and list glides. `MotionEffects` draws the progress
bar and hides an element for a reveal only after hydration and only while it is
below the window, so a missing script never hides content. `SmoothScroll` eases
wheel scrolling on public pages with Lenis; touch and reduced motion stay native.
On wide screens each home section fills one window, and Credentials shares the last
one with the contact band and footer. `PointerDepth` feeds
pointer positions to CSS variables for card tilt. The home stage fills the
window with one fixed picture at every size; only the sprite's broken edges animate,
and `HeroStage` spreads and fades the title as the stage scrolls away. The home model's tilt uses CSS
scroll timelines where the browser has them. `ResearchWall` hangs notes on a
curved wall that loops endlessly; short lists repeat, and only one copy of each
note is exposed to the keyboard and screen readers. The home page
renders tickets for the chosen notes and the first three of each topic on the
server; `SelectedResearch` only switches between them. Reading times are estimated
from each note's own words (`lib/reading-time.ts`).

The root layout wraps that visitor chrome (preview strip and header, contact
band, footer) in the client `VisitorOnly` gate, which leaves it out of the HTML
of admin and sign-in routes (`isAdminSurface`: first path segment `admin`,
`login`, `forgot-password`, `reset-password` or `confirm-email`). It decides
with `usePathname()` during server rendering, so it works in the Node admin,
the Cloudflare Worker and the static export without making public pages
dynamic. The protected admin layout draws its own header (`AdminHeader`: brand,
the Admin navigation, View site and a plain-POST Sign out; below 1024 px a menu
that also says which admin is signed in) and pages compose the
`AdminSection`, `AdminPageHead` and `AdminEditorBar` blocks. The header and page
heads use the public navy stage and seam; sections share the public column. The sign-in pages use `SignInShell`, a split
with the one-bit rider painting. Both opt into the public buttons, text links
and focus ring through `[data-admin-surface]`; the shared admin field, card and
status styles live in `admin.module.css`. The saved-article preview renders the
public article unchanged under the admin header.

The overview (`admin/page.admin.tsx`) shows release readiness from the real
build checks, content counts, the research table (`ResearchOrganizer` with
presentational `OrganizerRow`s) and a homepage link. Order changes stay a draft
until Save order, whose bar appears only while there is something to save so it
never covers a row on load. Each row's "On home page" tick saves at once through
`PUT /admin/api/research-home/` (`{ id, onHomePage }`) with the same collection
version as the order save; the response returns the new version, so an unsaved
order can still be saved, and a stale tab gets a conflict. Only the note's
`featuredOrder` changes in its stored JSON (local file or D1 row), so other
stored fields, including retired covers, are written back as they were. The
server refuses a fourth tick, there and in note create/update, but a note that
is already ticked may stay ticked; D1 re-counts ticked rows inside the update to
close the race between two tabs. Phones show the board's note cards with a
tools row for reordering, five at a time until Show all.

The research editor (`ResearchEditor`) renders its own `AdminEditorBar` inside
the note form, so the head's buttons share the form's lock while a save, upload
or refresh is running. The head shows the last saved title and status (never
the unsaved radio choice), the save line, Preview of the saved version, Save
draft (saves with status Draft, and asks first when that would take a live
note off the site) and a primary button named after its effect: Publish /
Publish changes, or Save example when Example is chosen. Both send the same
versioned `PUT`/`POST` with `If-Match` as before; ⌘S / Ctrl+S saves the status
chosen in the Publishing radios, and Enter in a field never submits. The head
is sticky on tall desktop windows, replacing the old bottom save bar. The body
is a main column (The note, whose opening line may be empty, Sections, Sheets & models, Sources) and an aside
(Publishing with note number, download, Reset edits and Remove note; Cover;
the public `ResearchCard` as the card preview). Sections (`ResearchSections`),
attachment fields and the rich-text image controls collapse with `hidden`
rather than unmounting, so error-summary links and editor undo history
survive, and any part with a validation issue stays open. Copy that names
storage follows `NEXT_PUBLIC_PORTFOLIO_DATA_SOURCE` (file names locally, D1
and the cloud trash in the Worker).

1. **Public build:** `npm run build` validates all JSON with Zod and checks
   referenced assets, selects notes for `SITE_MODE`, prepares visible downloads
   and images, writes preview/production discovery files, generates the
   link-preview picture (hero art only; its title and description come from the
   saved profile at request time on Cloudflare), then runs `next build` into `web/out/`. Production validation also
   requires an approved profile, a published note, and a valid HTTPS `SITE_URL`.
   `generateStaticParams` creates article routes from visible slugs.
2. **Admin access and save:** The two accounts are bootstrapped once from private
   configuration. Each admin route checks an active server-side session. Write
   requests must target the configured admin origin (or a local development
   origin), present the same Origin, and use the expected body type; JSON writes
   are size bounded. Routes validate with the
   same schemas as builds. The store checks a SHA-256 record or collection
   version (`If-Match`) to reject stale saves, then writes JSON through a
   temporary file and rename. A slug change changes the filename. Deletes move
   note JSON into ignored `.admin-trash/`. A successful server-mode edit
   revalidates visitor pages; saving content does not rebuild the static export.
   Admin management (`AdminAccounts`) lists the two equal slots (no invitations,
   roles or removal). Each admin changes only their own: rename (`PUT
   /admin/api/admins/{id}/` with the slot's `updatedAt`, 409 when stale) and,
   with password sign-in only, email changes. In
   cloud mode Clerk handles sign-in, so the page passes
   `signIn="clerk"` and hides the email form (its route answers 404).
3. **Uploads and embeds:** Sharp normalizes/crops accepted local images. In
   Cloudflare Workers, the browser normalizes images to bounded WebP objects
   before upload, and the Worker stores them directly in the private R2
   bucket without local disk or Sharp. Excel uploads are bounded and parsed
   in a Node worker locally; in Workers, the browser creates a bounded preview
   and the Worker validates the workbook ZIP structure and preview schema
   before storing the source and metadata. A shared schema validates saved
   metadata and browser responses before use. The local
   preview uses cached workbook values, not formula recalculation. Google Sheets and Microsoft
   embed input is reduced to a validated HTTPS provider URL; the public page
   displays provider iframes and original links. Provider access remains under
   Google/Microsoft sharing settings.
   The authenticated Unsplash route searches photos with the server-only
   `UNSPLASH_ACCESS_KEY`. The admin saves Unsplash image CDN and attribution URLs
   directly in the cover record, and the public pages hotlink that CDN image and
   show photographer/Unsplash links. Selecting a result triggers its API
   `download_location`; no Unsplash image bytes are copied into local storage.
4. **Recovery:** `content:backup` snapshots private content, public assets,
   and trash with checksums. `content:restore` verifies that snapshot and writes
   a new destination rather than merging into live content.
5. **Account recovery:** Resend sends a 15-minute link to an active admin email.
   Only its token hash is saved. Reset or password change updates the scrypt hash
   and revokes all sessions. Email changes require the current password and
   confirmation at the new address. Disabled accounts cannot sign in or reset.
   Either admin may request a confirmed email change for either account using
   their own password. Account IDs cannot be added or deleted; removing access
   disables the other account and revokes its sessions. The current admin
   cannot disable themself.
6. **Cloud mode:** The same guarded admin routes select D1 records and
   Clerk identities when `PORTFOLIO_DATA_SOURCE=cloudflare`.
   The Worker verifies the `__session` (or suffixed `__session_<hash>`) JWT with
   `@clerk/backend` against Clerk's JWKS (`CLERK_SECRET_KEY`), enforcing the issuer
   derived from `CLERK_PUBLISHABLE_KEY`, lifetime, and authorized party (`azp` =
   `ADMIN_ORIGIN`). If the signed token carries `email_verified: true` and `email`
   claims, the server uses that verified primary email directly; otherwise it fetches
   the user from Clerk's Backend API (`users.getUser`, cached per isolate for 60 s)
   and requires `primaryEmailAddress.verification.status === 'verified'`.
   The verified email must match an active `portfolio_admins` row, and the same check
   authorizes `/media/` draft previews. Active admin pages wrap their shell in
   `@clerk/react`'s `<ClerkProvider>` so short-lived session tokens refresh in the
   background, and returning page navigations with an expired `__session` but active
   `__client_uat` refresh through `/api/admin-auth/clerk-handshake/` with a validated
   same-origin `/admin/` return path. Signed-out, unauthorized, disabled, and
   misconfigured states render inside `SignInShell` on `/login/` with no public
   sign-up UI. Password, recovery, and email-change routes return 404, and sign-out
   revokes the Clerk session server-side, clears Clerk cookies, calls Clerk sign-out
   in the browser, and redirects to `/`. Clerk packages are imported only inside
   `.admin.tsx`/`.admin.ts` routes and cloud helpers, so the static export contains
   no Clerk code or keys. Content writes compare validated record hashes and
   D1 row versions before updating; trash copies and deletes in one D1 batch
   transaction.
   The Cloudflare Worker adapter does not load Node-only Sharp or filesystem
   modules into upload routes. Browser image normalization and workbook preview
   generation keep those uploads within the Worker runtime; server validation
   and bounded payloads remain in place. Image and workbook uploads go directly
   to private R2; a partial upload removes only that attempt's completed
   objects. PDFs are validated and uploaded directly to
   private R2. Public media routes check the current approved profile or
   published note before streaming a managed object. Uploaded objects that are
   not yet referenced can remain private. A failed cloud request returns an error and
   leaves the editor draft available for retry. Runtime configuration is read
   through a shared setting accessor: Node modes use `process.env`, while the
   Worker build resolves Cloudflare bindings inside the app's RSC/server runtime.
   On the first Cloudflare deployment, the deploy CLI needs required Worker
   secrets in a private temporary secrets file because the Worker does not yet
   exist for `wrangler secret put`. GitHub Actions creates that file from the
   `cloudflare-preview` environment secrets and does not upload it as an artifact.
   Unsplash search remains optional.
   The Worker entrypoint stays on Vinext's fetch handler so bindings remain
   available in that runtime; browser-visible mode flags are separately
   compiled into the client bundle.

### Agents (MCP server)

Admin mode, local and cloud. `/mcp/` answers MCP over Streamable HTTP with the official
SDK's web-standard transport. It is stateless: each POST builds a server, checks the
token and replies with JSON, so any Worker instance can answer. The [MCP guide](mcp.md)
covers connecting and using an agent.

- **Tools:** `lib/mcp/tools.ts` calls the same `data-source.ts` functions as the admin
  pages, so schemas, version checks, the home page limit, trash and LinkedIn sync all
  apply. Updates are partial: the saved record is read, merged and saved against the
  version the agent read. Article text arrives as Markdown and is converted to the
  editor's rich text (`lib/mcp/markdown.ts`), refusing what the article cannot show.
  Uploads, admin accounts, sign-in and the LinkedIn connection are not exposed.
- **Sign-in:** OAuth 2.1 for public clients: discovery documents under `/.well-known/`,
  open registration at `/mcp/register/`, PKCE (S256) and rotating refresh tokens at
  `/mcp/token/`. `/admin/connect/start/` checks the request, keeps it in a ten-minute
  cookie and opens `/admin/connect/` (or sends signed-out/stale cloud sessions through
  `/login/?next=%2Fadmin%2Fconnect%2F` or `/api/admin-auth/clerk-handshake/` so they
  return directly to `/admin/connect/`). Local sign-in lands on the overview, which links back to a waiting agent.
  The approval form posts back the exact request it showed, and must be same-origin and
  not framed.
- **Who gets access:** registering grants nothing. A code, and then a grant, exists only
  after an active admin presses Allow. Each request checks again that this admin is
  active and unchanged (`authVersion`), so disabling an admin, a local password or email
  change, or a rename in the cloud ends their agents' access.
- **Tokens:** random and stored only as SHA-256 hashes: codes last two minutes and work
  once, access tokens an hour, refresh tokens 30 days from last use. Reusing a replaced
  refresh token after a minute ends the connection.
- **Storage:** `agents.json` beside the local auth file (mode 0600), or the `mcp_clients`,
  `mcp_codes` and `mcp_grants` tables (migration `0005`). At most 500 idle registrations
  are kept.
- **Oversight:** the Agents card on Admin management lists connected agents; either admin
  can disconnect any of them. Each write logs the tool, admin and agent name, not content.

### LinkedIn connection and posts

Cloud mode only. `LinkedInCard` on Admin management shows a site switch (off by
default) and the connected member. Its routes under
`/admin/api/integrations/linkedin/` (`settings`, `start`, `callback`,
`disconnect`, `post`) use the normal admin and Origin checks; the local admin
answers 404, and while the switch is off so does every route except `settings`.
The [integration plan](../plans/LINKEDIN_INTEGRATION.md) tracks what is left.

- **Sign-in:** `start` stores hashes of a one-time state and a browser proof,
  puts the proof in an HttpOnly cookie, and returns LinkedIn's address.
  `callback` is a GET from linkedin.com, so the state and cookie replace the
  Origin check. State lasts ten minutes, is bound to the admin slot and its auth
  version, and is consumed by one conditional delete before LinkedIn is
  contacted. `oauth.ts` then exchanges the code and reads the member from UserInfo,
  refusing redirects. The admin returns to Admin management with an outcome.
- **Storage:** `linkedin_connection` (migration `0003`) holds one member. The
  token is AES-256-GCM encrypted with `LINKEDIN_TOKEN_KEY` and bound to the member.
  It is never sent to the browser. Changing the key makes the saved token
  unreadable, so reconnect afterwards.
- **Ownership:** either admin can use the switch or reconnect; only the admin who
  connected can disconnect, which deletes the token. Turning the switch off keeps
  the connection and clears pending sign-ins; a sign-in that finishes after that
  stores nothing.
- **Failure:** a denied or failed sign-in leaves any existing connection alone.
  If the status cannot be read (for example, migrations not applied), only the
  card reports it and the rest of Admin management works. Missing server settings
  hide Connect.
- **Posting:** a note opts in with its optional `linkedin.caption` field (empty
  uses the summary), saved with the note. After a cloud note is created, updated or
  trashed, `syncLinkedInPost` compares it with its `linkedin_post` row (migration
  `0004`) and calls LinkedIn's versioned Posts API within the same request. A
  published, opted-in note is posted; a changed caption updates the post; a note
  that is unpublished, made an example, opted out or trashed has its post deleted.
  Drafts and examples are never posted, nor is a note visitors could not open (no
  `SITE_URL`, or an unapproved profile).
- **No queue:** the saved note and the row together say what is still to do, so
  there is no outbox or cron job. Unfinished work is picked up by the next save or
  by Try again. A LinkedIn failure never fails the note's save.
- **Duplicates:** the row is claimed as `posting` before a create. A timeout, 5xx,
  missing post ID or interrupted request leaves it `unknown`, and it is not sent
  again until an admin confirms that the post is not on LinkedIn. A refusal is
  `failed` and is sent again on the next save or Try again.
- **Limits:** LinkedIn does not let the site read posts, so changes made there go
  unnoticed. A post's link, title and summary cannot be edited, so a changed slug
  is reported instead. Only the member who posted can update or delete a post.
  Posts that need attention are listed on the LinkedIn card.

## Security and failure boundaries

Local admin mode uses an HttpOnly, SameSite session cookie backed by hashed
random tokens in private JSON; cloud mode relies on Clerk and a verified Clerk
session JWT mapped to an active D1 admin slot instead. All pages and API handlers
check the admin, and write handlers check Origin. Local login and recovery limits
use the JSON store. The `workers.dev` hostname cannot reach the admin: it is not
`ADMIN_ORIGIN` and carries no valid authorized-party session for that origin.
Fixed account IDs are in code, but emails,
password hashes, sessions, and audit entries are private runtime data. The
Git-ignored `web/.env.local` supplies local server settings and Resend credentials;
initial admin passwords are read from it only during bootstrap and then removed.
A deployed host supplies the same settings through its environment or secret
manager. Admin secrets are never prefixed with `NEXT_PUBLIC_`. The
combined site's header and footer link to `/admin`; signed-out visitors are
redirected to login by the protected route. The static export omits these links.
Signing out revokes the session and redirects the browser to the public main page.
The JSON file must live outside `public/`, `src/content/`, and `out/`; it is ignored
by Git and excluded from content backups. Admin-only media endpoints require a
session. Separate `/media` routes serve only assets referenced by visitor-visible
notes, with draft assets available to an authenticated preview. The static
export has no runtime credentials or admin routes.
Input schemas reject invalid dates, duplicate IDs/slugs, unsafe asset paths,
unapproved embed hosts, HTTPS URLs containing credentials, and missing
referenced files. Uploads enforce type, size, and image pixel or workbook
processing limits. Known upload input failures return an editable 400 response;
unexpected filesystem or processing failures are logged locally and return a
generic 500 response. An upload that cannot finish writing its metadata removes
only the files created by that attempt. Admin validation errors remain editable;
stale versions return conflicts rather than overwriting newer content. The
admin validates response payloads before marking a draft saved; malformed
responses leave the draft available for retry. Corrupt workbook metadata is
treated as an unavailable attachment rather than rendered as rows. Recovery is through trash or
verified content backups.

There are no application webhooks, background jobs, scheduled jobs, or queue
retries in this repository; LinkedIn posts are synced during the note's save. Build generators run as explicit commands and
regenerate their owned outputs. Hosted embed failures are handled in the reader
with Reload and Open original; the site does not proxy provider content.

## Deployment and constraints

`web/vercel.json` configures a production static export to `out/`; any host
serving that directory with directory indexes and real 404 responses can serve
the public site. `docs/release.md` describes release prerequisites and rollback.
GitHub Actions checks pushes and pull requests and can be started manually. A
passing push to `develop` or a manual run selected on `develop` deploys the
preview Response Store Worker and site Worker through the `cloudflare-preview`
environment. `SITE_MODE=preview` builds are non-indexable and include samples;
they are not an access-control mechanism. Production deployment remains a
separate owner decision.

The local file-backed combined server needs a single writable instance and
persistent volume for credentials and content. Multiple writers to one JSON
file and ephemeral filesystems are unsupported in that mode. The cloud Worker uses D1, R2, and Clerk and needs no persistent application files.
`ADMIN_ORIGIN` must match the external HTTPS origin. The guard accepts the root
origin with an optional trailing slash, normalizes it before comparing the
request host, and fails closed on invalid values instead of throwing during the
admin render. In cloud mode `ADMIN_ORIGIN` is also enforced as the Clerk session
token's authorized party (`azp`).
`RESEND_API_KEY` and `RESEND_FROM_EMAIL` are needed only for local email
flows. The current static release path stays separate. Update this document
when verified changes alter these boundaries, data flows, ownership,
integrations, or failure behavior.
