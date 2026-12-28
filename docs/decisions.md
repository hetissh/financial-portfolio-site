# Implementation decisions

26 September 2026

| Decision | Basis |
| --- | --- |
| Implement the public finance/research portfolio | User accepted the plan and requested implementation |
| Use the corrected `personal_projects` path | User supplied the new path while implementation was in progress |
| Create an editorial visual design | Original source and screenshots were unavailable; the cached conversation only establishes responsive layouts, research cards, and scrolling problems |
| Warm paper, forest ink, Instrument Serif + DM Sans | Chosen design direction for a readable research portfolio; fonts are bundled locally |
| Render static pages with Next.js App Router | Agreed plan; no account system, financial feeds, or runtime database are required |
| Include three explicitly labeled sample notes | The owner has not yet supplied research; samples demonstrate reading and navigation without inventing credentials or investment results |
| Omit résumé and contact links until provided | Avoid false addresses and dead download buttons |
| Keep the document as the sole vertical scroller | Address the known mobile scrolling failure |
| Use native rail scrolling and explicit Back to top | Preserve normal touch behavior and reliable repeated activation |
| Separate preview and production content | Samples remain visible locally; drafts never render; production excludes samples and requires completed profile/content |

## 12 October 2026: fixed two-admin access

The owner replaced the earlier local-only, no-login editor decision with two
fixed admin identities, editable account details, a ban on self-removal, and
Resend password recovery. The two IDs live in code; a private JSON file stores
emails, scrypt password hashes, revocable sessions, recovery tokens, and audit
events. Exactly two identity slots must remain. Since 24 December 2026 both
accounts are permanent and each admin may change only their own name and email;
email changes require the account holder's password and confirmation at the new
address. The admin mode now supports a server build while the checked-in static
release configuration remains public-only. A combined deployment requires a
single writer and persistent storage; none is configured here.

## 27 September 2026: local admin

| Decision | Basis |
| --- | --- |
| Add a local-only content editor at `/admin` (`npm run admin`) | Owner asked for an admin page and chose a local editor over a hosted admin with Postgres or a Git-based CMS. The static export, hosting plan, and "no backend" release decision are unchanged |
| Gate admin routes with `pageExtensions` (`*.admin.tsx`) in a separate dev-server mode with its own `distDir` and tsconfig | Static export supports neither non-GET route handlers nor Server Actions. The separate mode keeps admin routes and their generated types out of `next build` and `npm run typecheck` |
| Validate every save against the full collection using the build schema; write atomically; trash instead of delete | The admin can't produce content that fails the build, and nothing is committed to git yet, so removals must be recoverable |
| No login; require local Host, same-origin Origin, and JSON bodies for writes | Blocks cross-site requests and DNS rebinding from other pages open in the owner's browser. The server binds to 127.0.0.1 only |

Estimate impact: none on the public release. The admin doesn't change the content contract. Affected phases: P2 (content workflow) and handover documentation.

Two implementation defects were found during browser/visual validation: rail snap padding made Previous appear enabled on load, and a `minmax` mobile column rule compressed the research cards. Snap offsets and fixed-percentage mobile column widths were corrected and regression checks added.

Test harness adjustments: macOS WebKit uses Option+Tab for link navigation; arrow tests await asynchronous control-state updates; history tests allow native scroll restoration after the header has been scrolled into view.

A final render measurement also revealed an article font-swap layout shift. Next.js local font loading with preloading and size-matched fallbacks eliminated measured CLS in the final local runs.


## Local admin and research workbooks — 2026-09-27

Retained Claude's local file-based admin and static public export. The `.admin.tsx` / `.admin.ts` routes exist only with `PORTFOLIO_ADMIN=1` on the development server, with a separate `.next-admin` directory and admin tsconfig. Local Host/Origin checks protect writes; the exported website has no admin routes.

The review fixed network failures leaving forms in Saving, unsaved navigation through Next links, stale-tab overwrites, editor state resetting on a slug rename, and newly published local URLs remaining unavailable. Saves/deletes use content hashes through If-Match; form controls are disabled during saves. Removed IDs are reserved by checking the trash before assigning another ID.

Added Excel uploads parsed in a bounded worker using SheetJS 0.20.3 from its official distribution. Archive checks precede decompression, and previews are capped at 12 visible sheets, 200 rows, and 30 columns. Values are cached Excel values; formulas are shown as data and do not execute or recalculate. The original download can contain hidden sheets/rows. Google Sheets attachments are validated sharing links and open externally.

Source workbooks stay inside src/content/workbooks. The export generator owns public/downloads/workbooks and includes only workbooks belonging to visible notes. Publishing in the editor changes source files; deployment remains a separate release step.

## 28 December 2026: replace Cloudflare Access with Clerk for cloud admin sign-in

| Decision | Basis |
| --- | --- |
| Replace Cloudflare Access with Clerk for cloud admin (`PORTFOLIO_DATA_SOURCE=cloudflare`) sign-in while keeping D1's two fixed admin slots | Owner's choice. Removes the Cloudflare Access application from the hosted admin boundary while keeping D1, R2, the Worker, MCP OAuth, LinkedIn, local password sign-in, and the static export unchanged |
| Use `@clerk/backend` (`3.41.0`, MIT) on the Worker and `@clerk/react` (`6.22.4`, MIT) only inside `.admin.tsx` routes, rather than `@clerk/nextjs` | `@clerk/nextjs` server helpers and middleware do not work cleanly under `vinext` on Cloudflare Workers, and keeping Clerk inside `.admin.tsx` routes guarantees zero Clerk code or keys in the static export and public visitor pages |
| Verify session JWTs on the server (signature, issuer derived from `CLERK_PUBLISHABLE_KEY`, lifetime, and `azp === ADMIN_ORIGIN`), require a verified primary email, and map it to an active D1 slot | A valid Clerk session grants nothing on its own. Custom `email`/`email_verified` claims avoid Backend API calls when configured; otherwise the server resolves and verifies the primary email via Clerk's Backend API (`users.getUser`, cached briefly per isolate) and never trusts unverified emails |
| Refresh expired short-lived session tokens through `<ClerkProvider>` in the admin shell and a dedicated `/api/admin-auth/clerk-handshake/` route, with strict same-origin `/admin/` return paths | Clerk session JWTs expire every ~60 seconds. Active admin tabs refresh in the background; returning navigations (such as `/admin/connect/`) with an active `__client_uat` cookie refresh through Clerk's handshake without needing a `proxy.ts`/`middleware.ts` file that would break static export |
| Offer Google sign-in alongside emailed codes | Owner's choice. Google only proves who someone is: the same verified primary email and active D1 slot checks still decide access |
| Disable public sign-up in the UI (`withSignUp={false}`, `transferable={false}`, hidden footer) and rely on Clerk Restricted mode in production | Only the two fixed admin accounts may use the admin; signed-in non-admin or disabled accounts see explicit states inside `SignInShell` with a working Sign out action |

## 27 December 2026: MCP server for agents

| Decision | Basis |
| --- | --- |
| Serve MCP from the admin app rather than a separate service | Owner asked to edit from any agent. The app already holds the validated, versioned saves and the admin identities |
| Allow only the two admins, by approving agents on a page behind the existing sign-in | Owner's requirement. No new identities, passwords or roles |
| Use the official MCP SDK for the protocol, and write the small OAuth server here | The SDK's OAuth server needs Express, and Cloudflare's OAuth library runs only on Workers, not in the local admin |
| Leave out uploads, admin accounts and the LinkedIn connection | Uploads need the browser's image and workbook processing on Workers. Account changes should stay with a person |

## 24 December 2026: LinkedIn posting

| Decision | Basis |
| --- | --- |
| Post an opted-in note automatically when it is published, and delete its post when it is unpublished | Owner's choice |
| Sync during the note's save, with no outbox, queue or cron job | The saved note and its post record already show what is left to do. A few posts by two admins do not justify a scheduled Worker handler |
| Never repeat an unconfirmed create without an admin checking LinkedIn | LinkedIn offers no way to look posts up, so a blind retry could post twice in public |
| Use the versioned Posts API for everything | The self-service endpoint can only create. Access to update and delete still has to be confirmed with the real app |

## 22 December 2026: one-bit scene covers replace the legacy artwork

| Decision | Basis |
| --- | --- |
| Covers are a one-bit scene, an uploaded or Unsplash image, or none; theme drawings, Hero Patterns, procedural and word covers are removed with their admin UI and the footer credit | Owner's decision for the Working Papers redesign; every card stays in the design's ink-on-paper palette |
| Normalise legacy covers on read to `suggestedScene(category, noteNumber)` instead of migrating stored data | Saved local JSON, D1 rows and backups must keep validating and rendering. The next admin save persists the new shape. Rolling the Worker back to an older build would fail to read notes saved with scene covers |
| Dither image covers in the browser on a canvas, at a fixed grid, with a plain-image fallback | The Worker has no image runtime, so server rendering would differ between local and cloud. A fixed grid and an in-house box filter keep the result deterministic and integer-scaled; dither is optional and off for existing image covers |
| Drop the research `theme` field | It only chose the removed theme drawings; Zod strips it from older records on read |

## 21 December 2026: move cloud mode from Supabase to Cloudflare

| Decision | Basis |
| --- | --- |
| Replace Supabase Postgres, Auth, and Storage with Cloudflare D1, Cloudflare Access, and R2 | Owner asked to migrate completely to Cloudflare; the Worker already ran there, and Supabase cloud mode was never cut over |
| Authenticate cloud admins with Cloudflare Access email one-time codes instead of app passwords | Owner's choice. Removes cloud password, session, recovery, and email-change storage and the Resend dependency in cloud mode. The app still verifies the Access JWT and requires an active D1 slot, so a slot can be disabled without editing the Access policy. Local mode keeps its password sign-in |
| Serve manual public downloads from an R2 custom domain | Owner's choice. Until the domain exists, the Worker serves the public bucket at `/media/files/` |
| One D1 database and one pair of buckets | Owner's choice; there is a single preview environment, and production will share it |
| Enforce visitor filtering in code | D1 has no row-level security; the reader drops unpublished notes and placeholder profiles, with unit tests |
| Seed from local content, not Supabase | Supabase admin accounts were never bound, so the cloud copy could not have newer edits than `src/content/`; Supabase Storage was also timing out |
| Run Cloudflare account changes through the Cloudflare MCP server via Codex | Owner's instruction; schema, seed, and uploads were applied and verified that way |

