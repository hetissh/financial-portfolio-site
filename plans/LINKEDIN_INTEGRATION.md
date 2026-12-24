# LinkedIn posting for research notes — future plan

Status: **Phases 2 to 4 built, not yet run against LinkedIn.** Connection, automatic
posting, caption updates, deletion and the editor fields pass tests with mocked
LinkedIn responses and the real migration SQL. Phase 1 still needs the owner's
LinkedIn app. Not started: images on posts, expiry reminders and audit events.

Owner's decisions, 24 December 2026: post automatically when an opted-in note is
published, and delete the post when the note is unpublished. A note that is
published again is therefore posted again. Posts are synced during the save instead
of by a cron job (see `docs/architecture.md`), which replaces the outbox and job
design below.
Added 22 December 2026.

The [self-service sharing guide](https://learn.microsoft.com/linkedin/consumer/integrations/self-serve/share-on-linkedin)
documents creating member posts. The [versioned Posts API](https://learn.microsoft.com/linkedin/marketing/community-management/shares/posts-api?view=li-lms-2026-09)
documents updating and deleting posts. Confirm those operations with the
portfolio's LinkedIn app before enabling automatic sync.

Technical reference: [LinkedIn integration guide](reference/linkedin-blog-integration-guide.md)
(OAuth, endpoints, lifecycle states, error matrix, test matrix). This plan adapts
that guide to this repository; where they differ, this plan reflects the
codebase and the guide reflects LinkedIn's APIs.

## Goal

- Any research note can also be posted to the owner's LinkedIn profile, **only
  if opted in** for that note.
- The site and LinkedIn stay in sync: publishing, editing and unpublishing a note
  are reflected in its LinkedIn post as far as LinkedIn's APIs allow.
- LinkedIn is connected through OAuth 2.0, and **only after the integration is
  switched on in the admin pages**. With it off, nothing LinkedIn-related runs or
  is reachable.

## What "in sync" can mean

The site stays the source of truth. Sync runs one way, from the site to LinkedIn:

| Site event | LinkedIn effect | Constraint to confirm in phase 1 |
| --- | --- | --- |
| Opted-in note is published | Create one feed post (caption plus a link back to the note) | `w_member_social` (Share on LinkedIn) |
| Published note is edited (title, summary, caption) | Update the post's text | Partial update needs the versioned Posts API; the link-preview title and image may not be editable after creation. Without access, show "LinkedIn post out of date" with a manual action |
| Note is unpublished, trashed or opted out | Delete the post, after confirmation or according to a setting | Delete is documented for the versioned API; verify it with the real app |
| Note is restored from trash | Offer to post again, never automatically | Avoids surprise reposts |
| Post is edited or deleted on LinkedIn | **Not detectable** | Reading personal posts (`r_member_social`) is restricted, so the publication ledger records the last known state |

Never repost because a note was edited. Never retry a create automatically after
an uncertain outcome (see the guide, §12).

## Opt-in model (three levels)

1. **Site switch.** A "LinkedIn posting" setting in admin, off by default. While
   off: no Connect button, the LinkedIn admin routes return 404, no jobs run and
   no LinkedIn requests are made.
2. **Connection.** Once the switch is on, an admin connects through OAuth with
   scopes `openid profile w_member_social` only. The admin page shows the
   connected member, expiry (about 60 days, no refresh for self-service apps) and
   Reconnect and Disconnect. Disconnecting deletes stored tokens and pauses
   pending jobs; it never deletes existing posts.
3. **Per note.** The research editor gets "Also post to LinkedIn" (off by default),
   a caption field prefilled from the summary, a preview, and a status line with a
   "View on LinkedIn" link. Sample notes (`status: sample`) and drafts can never
   be posted.

## How it fits this codebase

- **Cloud mode only.** The integration needs the Worker, D1 and secrets. The local
  static export and local admin hide it entirely.
- **Routes:** admin-only `*.admin.ts` routes under `/admin/api/integrations/linkedin/`
  (`start`, `callback`, `disconnect`, `publish`, `retry`, `reconcile`), behind
  Cloudflare Access and the D1 admin-slot check like the existing admin APIs. The
  OAuth redirect URI must sit under `/admin*` so Access covers the callback. OAuth
  `state` is one-time, short-lived and bound to the admin session.
- **Secrets:** `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` and a token-encryption
  key as Worker secrets, through the existing deploy secret flow and
  `runtimeSetting`. Member tokens are encrypted with AES-GCM (WebCrypto) before
  being stored in D1. Tokens, codes and signed upload URLs are never logged or
  sent to the browser.
- **Data:** a new D1 migration in `web/cloudflare/migrations/` adds:
  - `linkedin_connection`: one row holding member URN and name, encrypted token,
    expiry, granted scopes, status, and which admin connected.
  - `linkedin_publication`: unique per note and connection, holding post URN,
    status, attempt ID, a snapshot hash of what was posted, the last synced note
    version and the last error.
  - Audit events, reusing the existing admin audit pattern.

  Content backup and restore must exclude tokens.
- **Jobs:** the publication or outbox row is written in the same D1 batch as the
  version-checked note save. A Cloudflare Cron Trigger (or a Queue if volume ever
  needs one) processes due rows, using the guide's states (`QUEUED` … `PUBLISHED`,
  `REAUTH_REQUIRED`, `UNKNOWN_OUTCOME`). Row claiming uses D1-compatible
  conditional updates, because D1 has no `SELECT … FOR UPDATE SKIP LOCKED`.
- **Content mapping:**
  - caption: the editable caption, defaulting to the summary, with optional tags
    as hashtags;
  - link: the canonical `SITE_URL/research/<slug>/`;
  - image: the note's cover (a scene, or an image with its dither setting) or a
    per-note Open Graph image. Today `social.png` is site-wide, so per-note Open
    Graph metadata is a likely prerequisite for good link previews.
- **Two admins:** the connection belongs to the site owner's LinkedIn account. Only
  the connecting admin, or an explicit reconnect, can change it. Both admins see
  status.

## Decisions needed before starting

1. API path: self-service `/v2/ugcPosts` (create only), or the versioned Posts API
   (create, update and delete; needs confirmed access). Edit-sync depends on this.
2. Unpublish behaviour: ask each time, always delete, or never delete.
3. Post shape: link share (recommended), text only, or image post.
4. Auto-post when an opted-in note is published, or require a manual "Post now"
   with optional scheduling.
5. Whether to add per-note Open Graph images first.
6. Separate development and production LinkedIn apps and redirect URIs.

## Phases

1. **Feasibility:** create the LinkedIn developer app, enable Share on LinkedIn and
   OpenID Connect, complete OAuth against the deployed preview, and post and
   delete a clearly marked test post. Record which endpoints and scopes are really
   granted.
2. **Opt-in switch and connection:** admin setting, OAuth routes, encrypted token
   storage, connection page and the D1 migration.
3. **Publication ledger and worker:** outbox row with note saves, cron
   processing, idempotency, `UNKNOWN_OUTCOME` reconciliation and audit events.
4. **Editor integration:** per-note opt-in, caption preview, status and history,
   and the edit, unpublish and restore flows from the sync table.
5. **Media and polish:** cover or Open Graph image upload, expiry reminders and
   failure alerts.
6. **Release:** the guide's test matrix (§17) plus this repository's checks:
   - switch off means no routes and no jobs;
   - sample notes and drafts are never posted;
   - trash and restore;
   - two-admin access;
   - backups contain no tokens.

   After that, the usual showcase-note and QA-evidence routine from `AGENTS.md`.

Licensing note: the guide lists Postiz (AGPL-3.0) as architectural inspiration
only; do not copy its code into this project.
