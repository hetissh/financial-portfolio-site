# Financial Portfolio Site

A responsive finance/research portfolio built with Next.js, React, TypeScript, and static export.

Repository development instructions are in [AGENTS.md](AGENTS.md) (also used by
[CLAUDE.md](CLAUDE.md)). Read the maintained [architecture](docs/architecture.md)
and [coding standards](docs/coding-standards.md) before substantial changes.
Shared engineering defaults are in [docs/ai-rules/](docs/ai-rules/); the
repository-specific instructions and documented decisions take precedence.

Project: `/Users/hetissh/Workspace/personal_projects/financial-portfolio-site/`

## Run locally

```sh
cd /Users/hetissh/Workspace/personal_projects/financial-portfolio-site/web
nvm install
nvm use
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). If you use a different Node manager, install the version in `web/.nvmrc` first. Dependencies are pinned in the lockfile.

To inspect the generated static site:

```sh
npm run build
npm run preview
```

Open [127.0.0.1:4173](http://127.0.0.1:4173). The preview server binds only to this machine. `PORT=4174 npm run preview` selects another port.

## What's implemented

- Home page on a navy one-bit stage, with an example valuation driven by a slider, ticket cards for selected research and a credentials ledger.
- Capsule navigation, dithered seams between navy and paper, and a Pause motion switch.
- Research index with a curved wall of notes to drag or scroll through.
- Research archive with category filters, search, and card/list views, plus article contents navigation and an illustrated 404 page.
- Explicit Back to top scrolling on every activation, keyboard focus restoration, and reduced-motion support.
- Self-hosted fonts, local illustrations, generated social image, and page metadata.
- Validated content, draft exclusion, preview/production modes, and automated checks.
- Protected admin for profile/research editing, two fixed accounts, password recovery, validation, conflict-safe saves, and trash recovery.
- Research spreadsheet attachments with inline Google Sheets/Excel embeds, an expanded reader, and local Excel previews/downloads.

The current preview contains three clearly labeled **example notes** and editable
profile defaults. The site uses the supplied Working Papers HTML boards for its
home, archive, article, contact, and missing-page designs. Public content comes
from the saved profile and research. The home valuation model uses fictional cash
flows, labeled as illustrative. Saved covers, résumé visibility, certifications,
and contact methods are reflected on the public pages.

## Open the local admin

Use the Git-ignored `web/.env.local` as the local environment configuration for the whole web app. Copy `.env.example` if it does not exist, restrict it to your account (`chmod 600 web/.env.local` from the repository root), and set two different admin emails and initial passwords (`ADMIN_ONE_EMAIL`, `ADMIN_ONE_PASSWORD`, `ADMIN_TWO_EMAIL`, `ADMIN_TWO_PASSWORD`) only for the first bootstrap. Use passwords of at least 12 characters. Then, from `web/`, run:

```sh
npm run admin:bootstrap
npm run admin
```

Open [127.0.0.1:3000](http://127.0.0.1:3000/) and choose **Admin** in the main navigation or footer. Signed-out visitors reach the login page; signed-in admins reach the content desk. `npm run admin -- --port 3100` uses port 3100 instead. Bootstrap refuses to overwrite an existing auth file. After bootstrap, remove the two initial passwords from `.env.local`; changing them there later has no effect, so later password changes happen through recovery (Forgot password). The private auth JSON at `PORTFOLIO_AUTH_FILE` (default `.admin-data/auth.json`) stores only password hashes, sessions, recovery token hashes and audit events. Keep this file private and on persistent storage. It is ignored by Git and excluded from content backups and the static export.

`web/tests/fixtures/admin-accounts.json` is disposable test data. Editing it does not change either live admin account. Use the configured reset flow to change your password. Passwords must be at least 12 characters. The password fields have Show and Hide controls for the value currently typed; stored password hashes cannot be displayed.

The Admin management tab lists exactly two fixed account slots. Both are permanent. Each signed-in admin can change only their own display name and, with their password, request a confirmed change of their own email. The API refuses changes to the other account and any request to remove access.

For forgot-password and email confirmation, set `ADMIN_ORIGIN` (locally `http://127.0.0.1:3000`), `RESEND_API_KEY`, and `RESEND_FROM_EMAIL` in `.env.local` or the host's environment. Restart the admin server after changing these settings. Verify the sender domain in Resend. A reset link expires after 15 minutes, works once, and signs out existing sessions. If both passwords or an admin mailbox are unavailable, recovery requires restoring the protected auth file or operator access to the host; there is no open sign-up or public recovery override. Never prefix admin secrets with `NEXT_PUBLIC_` or put real values in `.env.example`, fixtures, or tracked source.

The admin edits the same JSON content used by the public build. The static preview on port 4173 has no admin or login routes. Stop the admin before running a static release build. For a combined public site and admin server, `npm run build:admin` and `npm run start:admin` create and run a server build. That host must provide a single writable instance with persistent storage for `PORTFOLIO_AUTH_FILE` and `src/content`, HTTPS, `ADMIN_ORIGIN`, and the Resend settings. The checked-in `vercel.json` still deploys only the public static export; the Cloudflare Workers pipeline is documented below.

### Edit with an agent (MCP)

The admin server is also an MCP server, so agents such as Claude, Antigravity and Cursor can read and edit notes and the homepage. Its address is `<admin address>/mcp/`, shown with a Copy button in **Admin management → Agents**.

1. Start the local admin (`npm run admin`) or use the deployed site.
2. Add the address to your agent. For Claude Code:

   ```sh
   claude mcp add --scope user --transport http portfolio http://127.0.0.1:3000/mcp/
   ```

3. Sign in from the agent (`/mcp` in Claude Code), then choose **Allow** in the browser. Only the two admin accounts can.
4. Ask for a change, such as "Create a draft note called Bank margins with two sections".

New notes are drafts unless you ask otherwise. Agents cannot upload files or change admin accounts, sign-in or the LinkedIn connection, and you can disconnect one at any time from the Agents card. The [MCP guide](docs/mcp.md) covers other agents, every tool, Markdown support and troubleshooting.

### Cloudflare Workers CI/CD

`.github/workflows/ci.yml` runs the project checks and a Cloudflare Worker build
for pushes and pull requests. A successful push to `develop` also deploys the
preview Worker and its Response Store. To enable deployment, create a GitHub
Actions environment named `cloudflare-preview`, then add:

- Secret `CLOUDFLARE_API_TOKEN`: for first deployment, an account-scoped token with Workers **Admin** and Workers R2 Storage **Edit** permissions. The initial run creates the two Workers and Response Store bucket. After they exist, replace it with a token scoped to those Workers with **Edit** plus R2 Storage **Edit**.
- Variable `CLOUDFLARE_ACCOUNT_ID`: the account ID shown in the Cloudflare dashboard.

After the first run creates the site Worker, configure its runtime secrets
before hosted testing: `SITE_URL`, `ADMIN_ORIGIN`, and `ACCESS_AUD` (the
Cloudflare Access application's audience tag). Add `UNSPLASH_ACCESS_KEY` if
admin image search is needed. D1 and R2 are Worker bindings declared in
`web/cloudflare.config.ts`, not secrets.
These application secrets stay in Cloudflare; the GitHub deploy job only needs
the Cloudflare deployment token. The preview remains in `SITE_MODE=preview` and
is not a production release. Production automation should be enabled only after
the release checklist and hosted admin/upload verification pass.

The admin Overview shows published and draft counts, release blockers, and compact research ordering. Use **Homepage** for the portfolio title, hero description, and research introduction; **Profile** holds identity, release approval, and preserved About/Contact content. You can create research, reorder sections, preview drafts, publish notes, and move notes to `.admin-trash/`. Reset edits restores the last saved version. Unsaved edits prompt before navigating through links or closing the tab. Saves from an older tab are rejected so they cannot overwrite newer edits; reload to review the saved version.

### Arrange cards and number notes

On the admin Overview, drag a row's number to arrange the notebook, then click **Save order** (the bar appears once there is something to save). On mobile, drag the same number in a card's tools row; phones show five cards until **Show all**. Arrow buttons and keyboard arrow keys are available too; Home/End move a focused handle to the first/last position. Escape cancels a drag and **Reset order** discards an unsaved arrangement. Older tabs cannot overwrite a newer saved order.

Every note has a number (**01**, **02**, etc.) following the visible notebook order, shown in the card's meta row and on a note without a cover. The same note keeps its number on the home rail, archive and article. Cover art never carries text. In a note's Cover section, leave **Note number** empty for automatic numbering, or enter a whole number from 1 to 9999 to override it. Tick **On home page** in the Overview table (saved at once) or **Show on home page** in a note's Publishing section to select notes for the home rail, up to three; when three are ticked, the other boxes are disabled until one is unticked. The saved notebook order also arranges the selected cards. If no visible notes are selected, the home rail shows the first three visible notes in notebook order.

The arrangement is stored in `web/src/content/research-order.json` when you save it. Keep this file with content backups. Rebuild the static preview after saving an arrangement or changing a note number.

### Choose and customise card artwork

Open a research editor and select **Cover** in the editor shortcuts. The **Cover artwork** section offers:

- **One-bit scenes:** nine ink-on-paper still lifes (balance, hourglass, polyhedron, coins, dividers, steps, books, magic square, bank). The scene suggested for the note's category is marked; new notes start with it until you choose.
- **Upload image:** upload a JPEG, PNG or WebP up to 10 MB and 40 megapixels. Drag, zoom, or use position sliders to choose the crop. **Use this crop** applies it to the preview; **Adjust image crop** reopens the original. Cancelling preserves the current cover.
- **Unsplash:** search and choose a photo (needs `UNSPLASH_ACCESS_KEY`); the photographer is credited on the note.

For an image, **Show this image in ink and paper** turns on the one-bit dither, and **Brightness** and **Contrast** adjust it with a live preview. **Remove cover** leaves the note with its numbered tile. The note page band shows the shared one-bit banner unless the cover is an image.

Click **Save changes** to keep the cover on the home card, research index and article. **Reset edits** returns to the last saved cover. Notes saved with the retired theme drawings, Hero Patterns or generated covers show their suggested scene; saving them keeps it.

Imported originals and crop metadata are stored privately in `web/src/content/images/`. Builds regenerate `public/images/covers/` with only cropped images used by visible notes. Draft images, originals and unattached uploads are excluded. Production also excludes sample covers. Keep the private source folder with your content backups so crops can be adjusted later. Image crops are saved at a 1.55 aspect ratio; cards show them at 16:10 and the note band at its own height, both centre-cropped.

### Research sheets

Open a research editor and use the **Sheets & models** shortcut:

- Upload an `.xlsx` workbook up to 5 MB. The note shows it as an open workbook window: sheet tabs, cached values, an fx bar that shows the formula of the selected cell, and a Download workbook button for the original. The first row is styled as column headings and a last row labelled "Total" is highlighted. It does not recalculate Excel formulas. Save your workbook in Excel before uploading.
- Attach a Google Sheets sharing link, and optionally its published embed link. Published sheets appear inline with Expand and Open original; ordinary sharing links stay available as external links. Access follows the provider’s settings.
- Attach an Excel embed from OneDrive or SharePoint, or add a hosted embed link to an uploaded workbook. The hosted viewer appears inline, while the uploaded original remains downloadable.
- Save the note after adding, renaming, or removing an attachment. Drafts can be previewed from the admin.

To embed Google Sheets, use **File → Share → Publish to web → Embed**. Paste its `/pubhtml` URL or iframe code into **Google Sheets embed URL or code**, click **Preview Google embed**, then **Attach Google Sheet** and save the note. A sharing link is optional when the published embed is supplied. Choose only the tabs/range intended for visitors. Published sheets preserve provider formatting but are read-only and omit formulas and the editing toolbar. A published `/pubhtml` link entered directly as the sharing link is also embedded automatically.

For Excel, host the workbook on **OneDrive or SharePoint** and generate its embed code. Use **Embed an Excel workbook** to attach it, or fill an existing uploaded attachment’s **embed URL or code**. Paste the generated OneDrive `/embed` URL, or a SharePoint Excel URL with `action=embedview`; preview and save. An optional **original workbook link** is used by Open original. The app does not upload files to Microsoft. If an upload has no hosted embed, its existing local preview remains; clear an optional embed URL to restore it.

The **Expand** button promotes the same iframe to a large reader, preserving its selected sheet and scroll position. **Close** returns to the note and restores focus. On mobile, the reader fills the screen. **Reload** retries the provider frame, and **Open original** is always available for sign-in/access issues. Escape closes the reader while a parent-page control has focus; when the provider iframe has keyboard focus, use its surrounding Close button. Inline frames and original links are also present in HTML without JavaScript.

Only Google Sheets and generated OneDrive/SharePoint embed URLs are accepted. Pasted iframe code is reduced to its validated source URL; no pasted scripts, styles or HTML are inserted. Provider viewer appearance and controls cannot be restyled by this site. Test the hosted workbook in a private browser as a visitor before release; tenant restrictions, sharing settings and third-party browser policies can affect access. No existing note or sheet is made public automatically.

Provider references: [Google publishing and embedding](https://support.google.com/docs/answer/183965?hl=en), [OneDrive embedding](https://support.microsoft.com/en-us/excel/share-it-embed-an-excel-workbook-on-your-web-page-or-blog-from-onedrive), [SharePoint embedding](https://support.microsoft.com/en-us/excel/embed-your-excel-workbook-on-your-web-page-or-blog-from-sharepoint-or-onedrive-for-business).

Workbooks are stored in `web/src/content/workbooks/`. A build copies only workbooks attached to visible notes into `public/downloads/workbooks/`, a directory reserved for the generator. Production excludes draft and sample notes and their workbook downloads. Removed/unattached source workbooks are kept locally for recovery and never exported.

The **Beyond the bottom line** example includes a clearly labelled demonstration workbook with fictional figures. Replace it with your actual research before publishing.

Edits appear on the admin server immediately. To update the static preview on port 4173, run `npm run build` again. Publishing a note in the editor does not deploy a website.

## Edit the content

Change `web/src/content/profile.json` for name, monogram, headline, biography, and contact links. The browser tab icon uses the selected A⁽ⁿ⁾ mark or monogram; reload the combined site after saving it, or rebuild the static site to update its icon. Each contact link has a `label` and an HTTPS or `mailto:` `href`. In Admin → Profile, you can upload a PDF résumé or a PDF for each certification (up to 5 MB per file), set their visibility, and add certification dates, IDs, and HTTPS verification links. Uploading a résumé sets its **Résumé updated** date (shown on the home page as “PDF, updated Month YYYY”); you can change or clear it. The existing `resume` path remains supported for files already in `web/public/`. Local uploads are private under `src/content/resumes/` and `src/content/certifications/`; saving visible entries copies only their PDFs into generated public download directories. Hiding an entry removes its public copy. Content backups retain the private sources. In cloud mode, managed PDFs are stored in the private R2 bucket and served only while their profile entries are visible.

Research lives in `web/src/content/research/*.json`. Use one record per note, with a unique `id` and `slug`, a summary, body sections, and optional source links. Citations are optional for published notes and production releases. An optional `download` uses a local public-file path. Three statuses are supported:

| Status | Preview build | Production build |
| --- | --- | --- |
| `draft` | Excluded | Excluded |
| `sample` | Visible with example labels | Excluded |
| `published` | Visible | Visible |

A note's optional `cover` is a scene (`{ "type": "scene", "scene": "books" }`) or an image cover. `featuredOrder` marks selection for the home rail (at most three; the admin refuses a fourth) and supplies the original sorting fallback until an arrangement is saved. The saved `research-order.json` arrangement takes precedence. Content that ticks more than three notes still validates: the home shows the three with the lowest `featuredOrder`, and `validate:content` prints a note. If no visible records have `featuredOrder`, the home shows the first three visible notes. Optional `noteNumber` overrides the automatic cover number. Dates use `YYYY-MM-DD`.

After editing, run `npm run validate:content` and build again. Save the `src/content` folder, including workbook files, in your backups. Invalid dates, duplicate slugs, unsafe URLs, and missing local downloads stop the build. Research rendering escapes text rather than injecting HTML.

## Quality checks

Run from `web/`:

```sh
npm run format:check
npm run comments:check
npm run lint
npm run typecheck
npm run test:unit
npm run build
npx playwright install
npm run test:e2e
npm run test:e2e:admin
```

Use `npm run format` after editing maintained code. The formatter is scoped to
source, scripts, tests, and web configuration; private content and generated
build output stay outside that pass. Add a short purpose comment to each
maintained code file and explain non-obvious decisions near the relevant code,
as described in [coding standards](docs/coding-standards.md).

Public browser checks run against the static export on an isolated port (4187 by default). Admin checks start a separate server on port 4186 and edit temporary copies of the content. They cover Chromium, Firefox, WebKit, and mobile profiles. The test dataset currently uses the included example notes; update content-specific expectations alongside any changes to those fixtures. See [admin and sheets QA](docs/qa-evidence/ADMIN_REVIEW.md) for admin/sheets results and remaining manual checks. [Word-cover QA](docs/qa-evidence/WORD_COVERS.md) records the initial cover checks. [Artwork picker QA](docs/qa-evidence/ARTWORK_PICKER.md) records theme, pattern and crop checks. [Continuous-cover QA](docs/qa-evidence/PROCEDURAL_COVERS.md) records the expanded generator checks. [Original site QA](docs/qa-evidence/RESULTS.md) records the earlier public-site checks.

`PLAYWRIGHT_CHROMIUM_EXECUTABLE` optionally selects an existing Chromium binary. `PLAYWRIGHT_BROWSERS_PATH` optionally selects a browser cache. Neither is required for normal use after `npx playwright install`.

A GitHub Actions workflow is provided in `.github/workflows/ci.yml`. It runs checks and saves the browser report on pushes and pull requests. An `origin` remote is configured; the repository does not establish a hosting deployment.

## Release

Read [release and rollback instructions](docs/release.md). A production build requires an approved profile, at least one published research item, and a real HTTPS `SITE_URL`. Preview builds are marked `noindex` and include example labels. No website has been publicly deployed.

Cloud mode runs on Cloudflare Workers (`npm run build:vinext`) with
`PORTFOLIO_DATA_SOURCE=cloudflare`. It serves the public site and protected
admin from one origin: D1 holds content and the two fixed admin slots, R2 holds
uploads, and Cloudflare Access (email one-time codes) signs admins in, so there
are no cloud passwords or recovery emails. The schema and initial content are
loaded; the Access application, custom domains, admin email binding, and hosted
checks are still outstanding. Keep `PORTFOLIO_DATA_SOURCE` unset for local
workflows. See [release instructions](docs/release.md) for the remaining steps.

The initial specification and checklist remain in [the build plan](plans/BUILD_PLAN.md) and [acceptance checklist](plans/ACCEPTANCE.md). Implementation decisions are recorded in [decisions](docs/decisions.md).

### Local launch tools

From `web/`, `npm run release:check` reports all content/address blockers without changing files. The admin Release panel shares those checks. `npm run content:backup` creates and verifies a snapshot of private content, public assets and local trash. `npm run content:restore -- BACKUP NEW-FOLDER` verifies every checksum and restores into a new folder without overwriting your project. See [release and recovery](docs/release.md) for commands and limitations. Deployment and publication still require the owner's reviewed content and chosen host/domain.
