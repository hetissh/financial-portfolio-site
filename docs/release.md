# Release and rollback

Current status: implemented local preview with a configured `origin` Git remote.
This repository does not establish a hosting project, production domain, or public
deployment; confirm their external status before release.

## Finish the content

1. Update `web/src/content/profile.json` with the correct name, headline, bio and contact links. In Admin → Profile, tick **Approved for release** and save only after reviewing the profile (this sets `isPlaceholder` to `false`).
2. Add actual research as `published`. Citations/source links are optional, including in production; supplied sources still need a title and a valid HTTPS address. Keep unfinished notes as `draft`. The provided `sample` notes are excluded from production automatically.
3. Use the local admin’s **Sheets & models** section to attach real Excel workbooks or Google Sheets links. Builds export workbook downloads only for visible research, and remove obsolete generated downloads.
4. Use the profile editor for About and Contact copy. Set the Contact email to enable the email link; it opens the visitor’s email app. See [rich content editing](qa-evidence/RICH_CONTENT.md) for article formatting and images.
5. Upload a PDF résumé in Admin → Profile and enable its public link when ready. The build copies only the selected upload into `web/public/downloads/resumes/`. Manually supplied public résumé/research downloads can still use root-relative paths. Do not put private files into `public/`.
6. Complete the real-phone and screen-reader checks in `plans/ACCEPTANCE.md`.

## Read-only release check

From `web/`, run `npm run release:check`. This validates content/assets and reports all production blockers together: profile approval, published research and the HTTPS origin. Exit code `1` means blocked or invalid content; `0` means the content/address checks pass. It does not save, approve, publish or deploy anything. To check a chosen domain, use `SITE_URL=https://YOUR-REAL-DOMAIN npm run release:check`.

The local admin's Release panel uses the same checks. `SITE_URL` must be present when the admin server starts to show an approved address there; restart the admin after changing that environment variable. Contact email/links are a notice and citations remain optional. Source links supplied by the author are still validated.

## Admin account recovery and hosting

The admin now requires one of two fixed accounts. Bootstrap the private auth
JSON once with `npm run admin:bootstrap` and keep it outside source content,
public assets, Git, and the content backup. Use a separate protected backup for
this file; losing it means the passwords and current recovery addresses are
lost. `ADMIN_ORIGIN`, `RESEND_API_KEY`, and `RESEND_FROM_EMAIL` must be set for
forgot-password and email confirmation. Verify the sender domain with Resend
and test delivery to both admin mailboxes before relying on recovery.

`npm run build:admin` and `npm run start:admin` can run the public site and
authenticated admin on one server. This is a separate deployment choice from
the checked-in Vercel static export. A combined server needs HTTPS, one writer,
and persistent writable storage for `PORTFOLIO_AUTH_FILE`, `src/content`, and
uploaded files. Set `SITE_MODE=production` and a valid production `SITE_URL`
only after release content is approved. Do not run this server against an
ephemeral or read-only filesystem; no hosted admin deployment is configured in
this repository.

## Verified backup and recovery

Stop editing in the local admin while taking a snapshot. From `web/`:

```sh
npm run content:backup
npm run content:restore -- /absolute/path/to/BACKUP /absolute/path/to/NEW-recovery-folder
```

Backup prints a timestamped path under `web/.content-backups/`. It includes `src/content/` (profile, research, original/cropped images, workbooks and uploaded résumé sources), `public/` (including visible/generated and custom downloads), and `.admin-trash/` when present. SHA-256 checksums and sizes are stored in `manifest.json` and verified after creation. A backup that detects edits during copying has no complete manifest and must be retried.

Recovery verifies the manifest and every file before creating a **new** destination; existing folders, corrupt files, unsafe paths and symlinks are refused. The recovery folder has `src/content/`, `public/` and optional `.admin-trash/`. Compare recovered files before manually copying anything back to the working project; the command never merges into or overwrites it. The recovery destination is also refused under this app’s working content, public or trash directories. Snapshots and `.content-restores/` are ignored by Git and stay outside the static export. Keep a second copy off the development device. These snapshots do not replace source-control backups or a known-good release artifact.

## Build the release

Stop the local admin, then run from `web/` after loading Node from `.nvmrc`:

```sh
npm ci
npm run lint
npm run typecheck
npm run typecheck:admin
npm run test:unit
SITE_URL=https://YOUR-REAL-DOMAIN npm run release:check
SITE_URL=https://YOUR-REAL-DOMAIN npm run build:release
npm run preview
```

Replace the domain with your actual HTTPS origin. The production build rejects placeholder profiles, missing publication data, and invalid origins. It exports only published notes, generates the production sitemap/canonical URLs, and enables indexing. The export has no runtime admin API or secret to configure. Admin routes and private workbook sources are excluded.

Preview builds use `npm run build` and remain non-indexable. `noindex` and `robots.txt` are not access controls; use a protected host preview if content needs to remain private.

## Hosting configuration

### Cloudflare cloud mode (D1, R2, Access)

Cloud mode replaced the earlier Supabase preparation on 21 December 2026; the
Supabase project was never cut over and holds only the 20 October import. The
D1 database `financial-portfolio-site-db`, R2 buckets
`financial-portfolio-site-private` and `financial-portfolio-site-public`, and a
One-time PIN login method exist in the Cloudflare account.
`web/cloudflare/migrations/0001_init.sql` is applied. `npm run cloudflare:export`
produced the seed from local content (one profile, three sample notes, eleven
private objects), and every object was checksum-verified after upload. The
export never overwrites existing D1 rows; review its output before loading it.

Remaining before hosted testing:

1. Add the site domain to Cloudflare DNS and attach the Worker to it.
2. Connect the public bucket's custom domain and set `PUBLIC_MEDIA_ORIGIN` to
   it; until then, manual downloads are served through `/media/files/`.
3. Create a self-hosted Access application covering `<domain>/admin`, allow
   only the two admin emails with One-time PIN, and set a 12-hour session. Put
   its audience tag in the `ACCESS_AUD` secret.
4. Set the two admin emails on the `portfolio_admins` rows (lower case).
5. Set `SITE_URL` and `ADMIN_ORIGIN` to the domain's HTTPS origin.
6. Deploy the preview and test Access sign-in, disabled access, sign-out,
   profile edits, research publication, image and workbook uploads, and résumé
   and certification PDF visibility. Then disable the `workers.dev` route.

Agents (MCP):

1. Done on 27 December 2026: `0005_mcp_agents.sql` is applied to D1. A new database needs
   it after `0004`. Without it the Agents card says that agents could not be loaded, and
   connecting fails; the rest of the admin works.
2. Keep the Cloudflare Access application on `/admin*` only. `/mcp*` and
   `/.well-known/oauth-*` must stay reachable without Access, because agents call them
   directly; they check their own tokens. `/admin/connect/` must stay behind Access.
3. Add `<ADMIN_ORIGIN>/mcp/` to an agent, approve it, create a draft, then disconnect it
   and check that it is refused.

LinkedIn (optional):

1. Done on 24 December 2026: `0002_linkedin_oauth.sql`, `0003_linkedin_connection.sql`
   and `0004_linkedin_post.sql` are applied to D1. A new database needs them in that order.
2. Create a LinkedIn app with **Share on LinkedIn** and **Sign In with LinkedIn
   using OpenID Connect**. Register the redirect URI
   `<ADMIN_ORIGIN>/admin/api/integrations/linkedin/callback/`, including the final
   slash.
3. Add `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` and `LINKEDIN_TOKEN_KEY`
   (generate it with `openssl rand -base64 32`) as secrets in the
   `cloudflare-preview` GitHub environment, then deploy.
4. In Admin management, turn LinkedIn on and choose Connect.
5. Publish a clearly marked test note with **Post to LinkedIn** ticked. Check the
   caption (including brackets and `#`), the link and View on LinkedIn. Edit the
   caption, then unpublish the note and confirm that the post is gone. This shows
   whether the app may update and delete posts as well as create them.

Set `ADMIN_ORIGIN` to the site's HTTPS origin (for example,
`https://portfolio.example`); the admin guard normalizes a trailing slash and
rejects paths, credentials, query strings, or non-HTTPS hosted origins without
crashing the page render. Keep the Supabase project paused, not deleted, for a
two-to-four-week soak after cutover, take a final export, and only then delete
it.

The existing `vercel.json` configures only the static export. Cloudflare Workers
is the combined server target. GitHub Actions checks the Worker build on pushes,
pull requests, and manual workflow runs; after checks pass, pushes to `develop`
and manual runs selected on `develop` deploy the preview Response Store and site
Worker. Configure the GitHub `cloudflare-preview`
environment with a Cloudflare API token, account ID variable, and the required
application secrets: `SITE_URL`, `ADMIN_ORIGIN`, and `ACCESS_AUD`.
The LinkedIn secrets below are optional. Set
`SITE_URL` and `ADMIN_ORIGIN` to the Access-protected domain's HTTPS origin. `UNSPLASH_ACCESS_KEY` is optional. The
workflow passes these values to the first site Worker deployment through a
private temporary secrets file, then deploys preview mode only. Production deployment remains a manual release decision until the
production checklist and hosted admin, Access sign-in, and upload checks pass. The
current production validation deliberately will not publish the placeholder
profile.

A generic static host can also serve the generated `out/` directory. Configure directory indexes, trailing-slash redirects, and a real 404 response. Do not use a catch-all SPA rewrite to the home page.

Before production: verify a protected preview's home, direct research URLs, refresh, 404 status, fonts, images, source/download links, phone scrolling, and three successive Back to top activations. Configure HTTPS and check metadata/canonical URLs on the real origin. The owner must choose the hosting account and domain before this step.

## Rollback

Keep the previous static artifact and its corresponding source commit before publishing a new release. Re-deploy that exact artifact (or rebuild the recorded commit with its lockfile and production origin), then repeat the production smoke checks. Do not reset or rewrite Git history to perform a deployment rollback.

## Maintenance

Edit content → validate → build → review preview → publish. Review dead links and outdated research periodically. Update dependencies in a separate change and run the same tests. The provided CI runs the preview dataset; adapt content-specific E2E expectations if replacing the sample records. No recurring automation was created.

## Local content recovery

Reset edits restores unsaved form changes to the last saved version. It does not undo a saved edit. Recover saved content from your source commit or backup. Removed research JSON is kept in `web/.admin-trash/`; restore it into `src/content/research/` only after checking that its ID and slug are unique. Preserve `src/content/workbooks/` alongside research JSON. Restore a renamed note by renaming its JSON file and updating its slug together, then validate and rebuild.

Current launch inventory: [remaining end-to-end work](LAUNCH_CHECKLIST.md).
