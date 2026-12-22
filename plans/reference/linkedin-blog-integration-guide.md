# LinkedIn Integration for a Personal Blog Application

**Technical implementation guide | 22 December 2026**

## 1. Objective and scope

Integrate a personal blog application with LinkedIn so that publishing a blog article can automatically create a corresponding feed post on the owner's LinkedIn profile.

The blog remains the source of truth. The LinkedIn integration is a separate publishing destination, not a dependency of the blog publishing transaction.

### Expected features

- Connect a personal LinkedIn account through OAuth 2.0.
- Display connection status and token expiration; reconnect or disconnect.
- Publish immediately on blog publication, manually publish, or schedule separately.
- Preview and customize a LinkedIn caption, article URL, title, description and cover image.
- Prevent duplicate posts for the same blog and LinkedIn account.
- Track the external post URN and the lifecycle of each publication.
- Recover from permission errors, expired tokens, rate limits and failed jobs.
- Optionally update or delete external posts when explicitly requested and supported by granted permissions.

**Scope boundary:** A LinkedIn feed post that links to your blog is not a native long-form LinkedIn article or newsletter. The self-service Share on LinkedIn API documents feed sharing, not creation of native long-form articles. Do not promise native article or newsletter publishing from this integration. The main author target is a personal profile; company-page publishing and analytics are future extensions.

**Assumptions:** Your existing app has a backend, a database, authenticated admin access and stable public blog URLs. Examples use Node.js/TypeScript and PostgreSQL as a reference; adapt them to your actual framework. No live LinkedIn credentials were used to execute the API calls in this document.

## 2. Reference repositories and tools

| Project | Reference | Why it matters |
| --- | --- | --- |
| Postiz | [Repository](https://github.com/gitroomhq/postiz-app) · [Website](https://postiz.com) | Larger self-hosted scheduling platform; study OAuth connectors, media pipelines, work queues and publishing abstractions. AGPL-3.0; review licensing before incorporating its code into your app. |
| RSS to LinkedIn | [Repository](https://github.com/jackson2w/rss-to-linkedin) | Small, close match: RSS polling, Cloudflare Workers, KV-based deduplication and LinkedIn publishing. Review edge cases, API versions and license before reusing. |
| Official JS client | [Repository](https://github.com/linkedin-developers/linkedin-api-js-client) · [Post examples](https://github.com/linkedin-developers/linkedin-api-js-client/blob/master/examples/create-posts.ts) | Official REST client examples for OAuth and posts. Some examples pin older versions or use legacy identity endpoints. |
| Official Python client | [Repository](https://github.com/linkedin-developers/linkedin-api-python-client) · [Examples](https://github.com/linkedin-developers/linkedin-api-python-client/tree/main/examples) | Reference for a Python or FastAPI backend. |
| Be Everywhere Bot | [Repository](https://github.com/vas3k/be-everywhere-bot) | Cross-platform publishing and content adaptation examples. |
| n8n | [RSS-to-social workflow](https://n8n.io/workflows/15697-publish-rss-articles-to-linkedin-and-instagram-using-openai-and-gemini-images/) | An automation alternative if native integration is not needed. |
| IFTTT | [RSS-to-LinkedIn applet](https://ifttt.com/applets/G7jpfrvD-share-new-rss-feed-items-to-linkedin) | Quick RSS-to-personal-profile automation. |
| dlvr.it | [RSS publishing setup](https://support.dlvrit.com/hc/en-us/articles/200403114-How-do-I-post-my-RSS-Feed-Content-to-LinkedIn) | Hosted RSS distribution option. |

**Recommendation:** Build a small native integration using the official APIs. Use Postiz for architectural inspiration and RSS to LinkedIn for a simple automation reference. No full external scheduling platform is necessary for a single publishing destination.

## 3. LinkedIn Developer Portal setup

1. Open [LinkedIn Developers](https://www.linkedin.com/developers/) and create a developer application.
2. Enter the app name, logo, associated LinkedIn Page and required app information. If prompted, have an authorized Page administrator verify the app association. This association does not make the Page the author of personal posts.
3. In **Products**, request/enable:
   - **Share on LinkedIn** — personal publishing permission.
   - **Sign In with LinkedIn using OpenID Connect** — obtain the member's identity.
4. In **Auth**, copy the client ID and client secret into backend-only secret storage. Confirm the scopes actually granted to the app.
5. Register the exact OAuth redirect URL(s), e.g.:
   - Development: an accepted local or HTTPS tunnel callback, matching the portal configuration.
   - Production: `https://blog.example.com/api/integrations/linkedin/callback`
6. Complete applicable terms, privacy settings and verification requirements.
7. Authorize the LinkedIn profile used for publishing; first test a deliberately marked test post.
8. Confirm access to each chosen endpoint with the real app credentials. Use separate development and production apps if practical.

### Permissions

| Scope | Purpose | Access |
| --- | --- | --- |
| `openid` | OIDC authorization and subject identification | OIDC product |
| `profile` | Basic member profile | OIDC product |
| `email` | Email if needed; optional for publishing | OIDC product |
| `w_member_social` | Write posts on behalf of the authorized member | Share on LinkedIn self-service |
| `r_member_social` | Retrieve member posts/social data | Restricted; do not assume approval |
| `w_organization_social` | Write for an authorized organization | Separate access and Page-role checks |
| `r_organization_social` | Read organizational post data | Separate access and role checks |

For this application request only `openid profile w_member_social`. Add `email` only if needed. Do not use obsolete `r_liteprofile` and `r_emailaddress` scopes for new OIDC implementations.

Sources: [Getting API access](https://learn.microsoft.com/en-us/linkedin/shared/authentication/getting-access), [OIDC](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2), [Share on LinkedIn](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin).

## 4. API inventory and version strategy

### Authentication and identity

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `https://www.linkedin.com/oauth/v2/authorization` | User consent |
| POST | `https://www.linkedin.com/oauth/v2/accessToken` | Exchange authorization code; refresh only if eligible |
| GET | `https://api.linkedin.com/v2/userinfo` | Get the authorized member subject/profile |
| GET | `https://www.linkedin.com/oauth/openid/jwks` | OIDC signing keys when validating ID tokens |

### Publishing endpoints

The self-service documentation still specifies `/v2/ugcPosts` and `/v2/assets`. LinkedIn's Community Management documentation identifies the versioned REST Posts and Images APIs as replacements. Start with the self-service path documented for Share on LinkedIn; choose the versioned path if the app has confirmed endpoint access. Keep the provider implementation configurable. Do not automatically fall back to another create endpoint after an uncertain outcome.

| Method | Endpoint (base: https://api.linkedin.com) | Purpose |
| --- | --- | --- |
| POST | `/v2/ugcPosts` | Self-service text, URL and image feed shares |
| POST | `/v2/assets?action=registerUpload` | Self-service image upload registration |
| PUT | returned upload URL | Transfer raw image bytes |
| POST | `/rest/posts` | Versioned post creation |
| POST | `/rest/images?action=initializeUpload` | Versioned image registration |
| GET | `/rest/images/{encodedImageUrn}` | Inspect image processing, if read access is granted |
| GET | `/rest/posts/{encodedPostUrn}` | Read post, if granted |
| POST | `/rest/posts/{encodedPostUrn}` | Partial update, if supported |
| DELETE | `/rest/posts/{encodedPostUrn}` | Delete authored post, if supported |

For versioned /rest requests, set:
- `Authorization: Bearer ACCESS_TOKEN`
- `X-Restli-Protocol-Version: 2.0.0`
- `Linkedin-Version: 202611` (example supported version)
- `Content-Type: application/json` for JSON bodies.

At research time, LinkedIn's official versioning page lists November 2026 (`202611`) and its migrations page lists it as active. Recheck before deployment; pin one tested version, monitor sunset dates and upgrade proactively. /v2/ugcPosts requires the Rest.li protocol header and is not the same versioned REST surface.

Sources: [Self-service sharing](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin), [Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api?view=li-lms-2026-11), [Versioning](https://learn.microsoft.com/en-us/linkedin/marketing/versioning), [Migrations](https://learn.microsoft.com/en-us/linkedin/marketing/integrations/migrations).

## 5. Environment variables

```dotenv
LINKEDIN_CLIENT_ID=replace_me
LINKEDIN_CLIENT_SECRET=replace_me
LINKEDIN_REDIRECT_URI=https://blog.example.com/api/integrations/linkedin/callback
LINKEDIN_SCOPES=openid profile w_member_social
LINKEDIN_API_VERSION=202611
LINKEDIN_PUBLISH_API=ugc
LINKEDIN_AUTO_PUBLISH=false
LINKEDIN_TOKEN_EXPIRY_ALERT_DAYS=7
```

Use a secret manager or encrypted configuration for production secrets. Store member-specific tokens encrypted in the database, not in a shared static environment variable. Never send secrets or tokens to the frontend.

## 6. OAuth 2.0 integration

### 6.1 Authorization redirect

**GET** `https://www.linkedin.com/oauth/v2/authorization`

Parameters:

| Parameter | Value |
| --- | --- |
| response_type | code |
| client_id | LinkedIn app client ID |
| redirect_uri | Exact registered callback |
| state | Random cryptographic one-time value |
| scope | Space-separated approved scopes, URL encoded |

Node.js example (called by your authenticated connect route):

```ts
import { randomBytes } from "node:crypto";

const state = randomBytes(32).toString("base64url");
// Persist state (or its hash), the signed-in app user ID, expiry,
// and consumed status on your server before redirecting.
const url = new URL("https://www.linkedin.com/oauth/v2/authorization");
url.search = new URLSearchParams({
  response_type: "code",
  client_id: process.env.LINKEDIN_CLIENT_ID!,
  redirect_uri: process.env.LINKEDIN_REDIRECT_URI!,
  state,
  scope: "openid profile w_member_social",
}).toString();
// HTTP 302 redirect to url.toString()
```

### 6.2 Callback handling

Example:

```http
GET /api/integrations/linkedin/callback?code=AUTH_CODE&state=STATE
```

Validate that the state exists, is not expired or consumed, matches the originating user/session, and has not been tampered with. Consume the state atomically. If consent is denied, return a friendly status without changing an existing valid connection. If state validation fails, reject the request before exchanging the code.

### 6.3 Exchange code for access token

**POST** `https://www.linkedin.com/oauth/v2/accessToken`

```bash
curl -sS -X POST 'https://www.linkedin.com/oauth/v2/accessToken' \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  --data-urlencode 'grant_type=authorization_code' \
  --data-urlencode "code=$AUTH_CODE" \
  --data-urlencode "client_id=$LINKEDIN_CLIENT_ID" \
  --data-urlencode "client_secret=$LINKEDIN_CLIENT_SECRET" \
  --data-urlencode "redirect_uri=$LINKEDIN_REDIRECT_URI"
```

Illustrative response:

```json
{
  "access_token": "<access-token>",
  "expires_in": 5184000,
  "scope": "openid profile w_member_social",
  "id_token": "<OIDC-ID-token>"
}
```

Response fields may vary with approved products and scopes. Calculate `expires_at = token_received_at + expires_in seconds`, not a fixed expiry date. Use the access token for API requests, not the OIDC ID token. If consuming the ID token, validate signature, issuer, audience, expiry and nonce where applicable with a trusted OIDC library.

### 6.4 Obtain LinkedIn member identity

**GET** `https://api.linkedin.com/v2/userinfo`

```bash
curl -sS 'https://api.linkedin.com/v2/userinfo' \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

Illustrative response:

```json
{
  "sub": "AbC123Example",
  "name": "Example Author",
  "given_name": "Example",
  "family_name": "Author",
  "picture": "https://example.invalid/profile.jpg"
}
```

Build the author URN from the returned member identifier:

```text
urn:li:person:AbC123Example
```

Persist the subject and author URN against the internal account. Treat the OIDC subject as app-specific; do not equate it to an email address, vanity URL or unrelated app's member ID. Confirm the author URN on the first controlled posting test.

### 6.5 Expiry and refresh

LinkedIn documents a typical 60-day lifetime for access tokens. Programmatic refresh tokens are available for approved Marketing Developer Platform partners, and must not be assumed for a basic self-service app.

If a refresh token was actually issued and your app has eligible access:

```bash
curl -sS -X POST 'https://www.linkedin.com/oauth/v2/accessToken' \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  --data-urlencode 'grant_type=refresh_token' \
  --data-urlencode "refresh_token=$REFRESH_TOKEN" \
  --data-urlencode "client_id=$LINKEDIN_CLIENT_ID" \
  --data-urlencode "client_secret=$LINKEDIN_CLIENT_SECRET"
```

Rotate stored token values and expiration metadata according to the real response. Serialize refresh operations per connection. When no valid refresh mechanism exists, ask the owner to reconnect; pause affected jobs rather than dropping them.

On disconnect, stop future jobs, remove locally stored credentials and provide guidance to revoke the app through LinkedIn's account settings if desired. Do not delete already published posts implicitly.

Sources: [Authorization code flow](https://learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow), [OIDC](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2), [Refresh tokens](https://learn.microsoft.com/en-us/linkedin/shared/authentication/programmatic-refresh-tokens).

## 7. Self-service publishing API (MVP)

### 7.1 Create a text-only feed post

**POST** `https://api.linkedin.com/v2/ugcPosts`

Headers:

```http
Authorization: Bearer <access-token>
Content-Type: application/json
X-Restli-Protocol-Version: 2.0.0
```

Body:

```json
{
  "author": "urn:li:person:AbC123Example",
  "lifecycleState": "PUBLISHED",
  "specificContent": {
    "com.linkedin.ugc.ShareContent": {
      "shareCommentary": {
        "text": "I published a new article about making integrations reliable. Here is what I learned.\n\nRead more: https://blog.example.com/idempotency"
      },
      "shareMediaCategory": "NONE"
    }
  },
  "visibility": {
    "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC"
  }
}
```

### 7.2 Share a blog link as an article preview

Same endpoint and headers. The linked article lives on your blog; this does not create a LinkedIn-native article.

```json
{
  "author": "urn:li:person:AbC123Example",
  "lifecycleState": "PUBLISHED",
  "specificContent": {
    "com.linkedin.ugc.ShareContent": {
      "shareCommentary": {
        "text": "Why idempotency matters when building production integrations. My new article covers retry-safe workflows and event tracking."
      },
      "shareMediaCategory": "ARTICLE",
      "media": [
        {
          "status": "READY",
          "originalUrl": "https://blog.example.com/idempotency",
          "title": {
            "text": "Designing Retry-Safe Integrations"
          },
          "description": {
            "text": "A practical guide to handling duplicate events and uncertain outcomes."
          }
        }
      ]
    }
  },
  "visibility": {
    "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC"
  }
}
```

Example execution after saving either JSON example to `payload.json` and replacing identifiers:

```bash
curl -sS -D response-headers.txt -o response-body.json \
  -X POST 'https://api.linkedin.com/v2/ugcPosts' \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -H 'X-Restli-Protocol-Version: 2.0.0' \
  --data-binary @payload.json
```

Expect HTTP 201 and read the external post identifier from the case-insensitive `x-restli-id` response header. The response body may be empty; don't depend on JSON parsing it. Persist the complete URN, for example `urn:li:share:1234567890` or `urn:li:ugcPost:1234567890`. A typical user-facing feed URL is `https://www.linkedin.com/feed/update/{postUrn}/`; verify it opens the correct post before relying on it.

### 7.3 Image upload using the self-service assets API

**Step A: Register the image**

`POST https://api.linkedin.com/v2/assets?action=registerUpload`

Use the same authorization, JSON and protocol headers.

```json
{
  "registerUploadRequest": {
    "owner": "urn:li:person:AbC123Example",
    "recipes": ["urn:li:digitalmediaRecipe:feedshare-image"],
    "serviceRelationships": [
      {
        "relationshipType": "OWNER",
        "identifier": "urn:li:userGeneratedContent"
      }
    ],
    "supportedUploadMechanism": ["SYNCHRONOUS_UPLOAD"]
  }
}
```

If the app's endpoint does not accept synchronous registration, follow the permitted asynchronous upload flow and confirm processing before publishing. The synchronous option is documented by the Assets API.

The registration response provides:
- `value.asset`: the digital media asset URN.
- `value.uploadMechanism["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"].uploadUrl`: the upload URL.
- Any returned required upload headers.

**Step B: Upload image bytes**

```bash
curl -sS -i -X PUT "$UPLOAD_URL" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: image/jpeg' \
  --data-binary @cover.jpg
```

Use the real MIME type and any required upload headers returned by LinkedIn. The URL can expire and must come from LinkedIn, not an arbitrary user input. Check the upload's success and processing result as appropriate.

**Step C: Create image post**

```json
{
  "author": "urn:li:person:AbC123Example",
  "lifecycleState": "PUBLISHED",
  "specificContent": {
    "com.linkedin.ugc.ShareContent": {
      "shareCommentary": {
        "text": "A visual guide to event processing.\n\nRead the article: https://blog.example.com/events"
      },
      "shareMediaCategory": "IMAGE",
      "media": [
        {
          "status": "READY",
          "media": "urn:li:digitalmediaAsset:EXAMPLE_ASSET",
          "title": {
            "text": "Event processing diagram"
          }
        }
      ]
    }
  },
  "visibility": {
    "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC"
  }
}
```

Use `/v2/ugcPosts` again. An image post can contain the link in its commentary; this is distinct from an ARTICLE-type preview.

Sources: [Share on LinkedIn](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin), [Assets API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/vector-asset-api).

## 8. Versioned REST API (when access is confirmed)

### 8.1 Create text or article link post

**POST** `https://api.linkedin.com/rest/posts`

Example article preview; omit `content` for text-only posts. The optional thumbnail must be an uploaded image URN from the versioned Images API.

```json
{
  "author": "urn:li:person:AbC123Example",
  "commentary": "New article: designing retry-safe integrations. I explain why deduplication alone is not enough.",
  "visibility": "PUBLIC",
  "distribution": {
    "feedDistribution": "MAIN_FEED",
    "targetEntities": [],
    "thirdPartyDistributionChannels": []
  },
  "content": {
    "article": {
      "source": "https://blog.example.com/idempotency",
      "title": "Designing Retry-Safe Integrations",
      "description": "Event processing, duplicate prevention, and reliability.",
      "thumbnail": "urn:li:image:EXAMPLE_IMAGE"
    }
  },
  "lifecycleState": "PUBLISHED",
  "isReshareDisabledByAuthor": false
}
```

```bash
curl -sS -i -X POST 'https://api.linkedin.com/rest/posts' \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -H 'X-Restli-Protocol-Version: 2.0.0' \
  -H "Linkedin-Version: $LINKEDIN_API_VERSION" \
  --data-binary @payload.json
```

The versioned Posts API does not automatically scrape article URL metadata when creating an article post. Provide title and description yourself; upload the thumbnail explicitly if you want one.

### 8.2 Initialize image upload

**POST** `https://api.linkedin.com/rest/images?action=initializeUpload`

```json
{
  "initializeUploadRequest": {
    "owner": "urn:li:person:AbC123Example"
  }
}
```

Use versioned REST headers. Example response (illustrative):

```json
{
  "value": {
    "uploadUrl": "https://www.linkedin.com/dms-uploads/EXAMPLE",
    "uploadUrlExpiresAt": 1800000000000,
    "image": "urn:li:image:EXAMPLE_IMAGE"
  }
}
```

Upload bytes to the returned URL using the PUT pattern in section 7.3. Do not reuse expired URLs. The versioned Images API is asynchronous; synchronous asset upload is not supported here.

Where access permits, check:

```http
GET https://api.linkedin.com/rest/images/urn%3Ali%3Aimage%3AEXAMPLE_IMAGE
```

Inspect the returned `status` until the asset is available. Importantly, a versioned token with only `w_member_social` may be denied the GET operation. Do not build a mandatory polling loop that requires an unavailable scope. If no supported confirmation mechanism exists for the chosen flow, use the proven self-service path or defer image publishing; do not silently claim success.

### 8.3 Create an image post

Use the versioned create-post body in section 8.1, replacing the article content with:

```json
{
  "media": {
    "id": "urn:li:image:EXAMPLE_IMAGE",
    "altText": "Diagram showing a queue and event processor"
  }
}
```

Include the public blog URL in commentary if needed. Do not interchange versioned image URNs and legacy digital media asset URNs without an explicitly supported mapping.

### 8.4 Read, update and delete

Encode the external URN as a single path segment in code using `encodeURIComponent(postUrn)`.

**GET** `/rest/posts/{encodedPostUrn}` — if member read access is granted.

**POST** `/rest/posts/{encodedPostUrn}` — partial update with versioned headers plus `X-RestLi-Method: PARTIAL_UPDATE`.

```json
{
  "patch": {
    "$set": {
      "commentary": "Updated caption with a corrected explanation."
    }
  }
}
```

**DELETE** `/rest/posts/{encodedPostUrn}` — include versioned headers plus `X-RestLi-Method: DELETE`. Expect 204 on success. The versioned API documents repeat deletion as idempotent.

Confirm these operations with your actual app and token. Only expose supported operations in your UI. The self-service product's write permission does not grant unrestricted reading of personal posts. Do not rely on finding an existing post by author or searching the feed; use your own publication ledger.

Sources: [Posts API and operations](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api?view=li-lms-2026-11), [Post schema](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/post-api-schema), [Images API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api).

## 9. Suggested application architecture

```mermaid
flowchart TD
    A[Admin publishes blog] --> B[Database transaction]
    B --> C[Blog published]
    B --> D[Durable outbox / publication record]
    D --> E[Worker claims due job]
    E --> F{Connection valid?}
    F -- No --> G[Wait for reauthorization]
    F -- Yes --> H[Validate article and build payload]
    H --> I[Upload cover image if required]
    I --> J[Create LinkedIn post]
    J -- 201 with URN --> K[Record success and URN]
    J -- Known failure --> L[Retry or fail as appropriate]
    J -- Outcome uncertain --> M[Manual reconciliation]
    G --> E
    L --> E
```

### Triggering options

1. **Native event (recommended):** when the blog changes from draft to published, create an outbox/publication record in the same database transaction. A background worker consumes it independently.
2. **RSS polling:** if modifying the blog backend is difficult, expose `/rss.xml` and periodically process every newly discovered GUID, not just the newest item. Use a durable deduplication ledger.
3. **Manual action:** a button in the blog editor creates or schedules a LinkedIn publication.

Use your existing DB, background job library or a managed queue (SQS, Redis/BullMQ, etc.). For a personal blog a database-backed worker and one scheduler is often sufficient. Store scheduled timestamps in UTC and display in the user's chosen timezone.

### Example internal event

```json
{
  "eventId": "evt_example_001",
  "eventType": "blog.published",
  "occurredAt": "2026-12-22T08:00:00Z",
  "blogId": "blog_001",
  "revision": 3,
  "title": "Designing Retry-Safe Integrations",
  "canonicalUrl": "https://blog.example.com/idempotency"
}
```

Use a stable article identifier. The event can reference database content rather than embedding sensitive or large content. Persist a publishing snapshot so that retries do not unexpectedly change an approved caption.

## 10. Proposed internal backend endpoints

These are routes for your blog application, **not LinkedIn APIs**.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | /api/integrations/linkedin/status | Connection status, scopes and expiry (never token) |
| GET | /api/integrations/linkedin/connect | Start OAuth (admin only) |
| GET | /api/integrations/linkedin/callback | OAuth callback |
| DELETE | /api/integrations/linkedin/connection | Disconnect and pause jobs |
| PATCH | /api/integrations/linkedin/settings | Configure auto-publish and defaults |
| POST | /api/blogs/{blogId}/linkedin/preview | Compose and validate post preview |
| POST | /api/blogs/{blogId}/linkedin/publish | Queue immediate or scheduled publication |
| GET | /api/blogs/{blogId}/linkedin/publications | Retrieve publication history |
| POST | /api/linkedin/publications/{id}/retry | Retry a known safe failure |
| POST | /api/linkedin/publications/{id}/reconcile | Confirm uncertain result using verified post URN |
| POST | /api/linkedin/publications/{id}/cancel | Cancel an unclaimed/pending publication |
| PATCH | /api/linkedin/publications/{id} | Modify pending publication or supported external fields |
| DELETE | /api/linkedin/publications/{id}/remote | Explicitly delete an external post where permitted |

Example:

```http
POST /api/blogs/blog_001/linkedin/publish
Content-Type: application/json
```

```json
{
  "mode": "article",
  "commentary": "My new guide to reliable event processing.",
  "scheduledAt": null,
  "includeCoverImage": false
}
```

Return 202 Accepted once durable queue insertion succeeds:

```json
{
  "publicationId": "pub_example_001",
  "status": "QUEUED"
}
```

Never return PUBLISHED until the provider response has been committed. Protect every route with your app authorization and ownership rules, including CSRF protection for cookie-authenticated state-changing actions.

## 11. Data model (illustrative PostgreSQL)

Adapt internal ID types and foreign keys to the existing schema. All encrypted credential values below mean ciphertext with authenticated encryption and key metadata managed by the application/KMS, not merely encoded text.

```sql
CREATE TABLE linkedin_connections (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL,
    provider_subject text NOT NULL,
    author_urn text NOT NULL,
    display_name text,
    access_token_encrypted bytea,
    refresh_token_encrypted bytea,
    access_token_expires_at timestamptz,
    refresh_token_expires_at timestamptz,
    scopes text[] NOT NULL,
    status text NOT NULL CHECK (status IN
        ('CONNECTED', 'REAUTH_REQUIRED', 'DISCONNECTED')),
    auto_publish boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, provider_subject),
    CHECK (status <> 'CONNECTED' OR
        (access_token_encrypted IS NOT NULL AND
         access_token_expires_at IS NOT NULL)),
    CHECK (status <> 'DISCONNECTED' OR
        (access_token_encrypted IS NULL AND
         refresh_token_encrypted IS NULL))
);

CREATE TABLE linkedin_publications (
    id uuid PRIMARY KEY,
    blog_id uuid NOT NULL,
    connection_id uuid NOT NULL REFERENCES linkedin_connections(id),
    publication_number integer NOT NULL DEFAULT 1,
    blog_revision integer NOT NULL,
    mode text NOT NULL CHECK (mode IN ('text', 'article', 'image')),
    payload_snapshot jsonb NOT NULL,
    external_post_urn text UNIQUE,
    external_image_urn text,
    status text NOT NULL CHECK (status IN (
        'QUEUED', 'SCHEDULED', 'PROCESSING', 'SENDING',
        'PUBLISHED', 'RETRY_WAIT', 'FAILED',
        'REAUTH_REQUIRED', 'UNKNOWN_OUTCOME', 'CANCELLED', 'DELETED'
    )),
    attempt_count integer NOT NULL DEFAULT 0,
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    lease_until timestamptz,
    worker_id text,
    last_http_status integer,
    last_error_code text,
    last_error_message text,
    published_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (blog_id, connection_id, publication_number)
);

CREATE INDEX linkedin_publications_due
    ON linkedin_publications (next_attempt_at)
    WHERE status IN ('QUEUED', 'SCHEDULED', 'RETRY_WAIT');

CREATE TABLE linkedin_publication_attempts (
    id uuid PRIMARY KEY,
    publication_id uuid NOT NULL REFERENCES linkedin_publications(id),
    attempt_number integer NOT NULL,
    started_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    operation text NOT NULL,
    outcome text,
    http_status integer,
    provider_request_id text,
    error_code text,
    error_message text,
    UNIQUE (publication_id, attempt_number, operation)
);
```

On disconnect, atomically set DISCONNECTED and clear token ciphertext and expiration metadata; preserve publication history. A production alternative is a separate credential table whose rows can be deleted without deleting the connection or ledger.

Publication number 1 is the default one-post-per-blog rule. Only an explicit, confirmed republish action may allocate number 2 or above. Enforce allocation atomically.

## 12. Idempotency, lifecycle and failure handling

### Recommended rules

- Enforce one default publication per article and connection with a database unique constraint; conflict-safe inserts return the existing publication.
- Create the publication record transactionally with the blog status change.
- Process only a published, eligible article. Never publish drafts, private posts or scheduled blogs before they become public.
- Use transactional row claiming (e.g. SELECT ... FOR UPDATE SKIP LOCKED), lease/worker fencing, bounded timeouts and atomic status writes.
- Persist the `SENDING` state and an attempt identifier before making a non-idempotent create request.
- Store the full external URN on successful creation. Save it with success in the same DB commit.
- Do not blindly retry a POST after a network timeout, worker crash during SENDING, missing returned URN, or 5xx with ambiguous commit. The provider may already have created it.
- Move such records to UNKNOWN_OUTCOME. Ask the owner to inspect their LinkedIn activity and reconcile by supplying a verified URN or explicitly approving a new attempt after checking the feed.
- Read access may be unavailable, so local GET-before-create only checks the internal ledger; it cannot guarantee discovery of externally created posts.
- Provider-side idempotency keys are not assumed by this design. A unique local record alone does not provide distributed exactly-once semantics.

### Status transitions

| Status | Meaning / next step |
| --- | --- |
| QUEUED / SCHEDULED | Awaiting execution |
| PROCESSING | Worker is preparing payload/media |
| SENDING | Non-idempotent provider create in flight |
| PUBLISHED | 201 and external URN recorded |
| RETRY_WAIT | Known retryable failure, with scheduled next attempt |
| REAUTH_REQUIRED | Resume after successful reauthorization of the same account |
| FAILED | Permanent error or safe retry budget exhausted |
| UNKNOWN_OUTCOME | Possible remote success; do not auto-resend |
| CANCELLED | Job stopped before outbound create |
| DELETED | External delete confirmed |

Expired PROCESSING leases may be recovered if no non-idempotent create was attempted. Expired SENDING leases require reconciliation, not simply requeueing.

### Error matrix

| Result | Handling |
| --- | --- |
| 201 + post URN | Record success |
| 201 without URN or malformed receipt | UNKNOWN_OUTCOME |
| 400 / 422 | Validate schema, author, media, URL and length; correct before retry |
| 401 | Mark connection REAUTH_REQUIRED; reauthorize or refresh if eligible |
| 403 | Check granted scopes, resource access and account ownership; no blind retries |
| 404 | Check encoded URN/resource and selected API version |
| 409 | Inspect provider error, reconcile potential duplicate or conflict |
| 429 | Respect Retry-After if provided; otherwise use bounded backoff and quota information |
| 5xx / timeout after possible submission | Treat create result as uncertain unless provider evidence proves it was not applied |
| Definitive failure before submission | Retry safely with bounded exponential backoff and jitter |

Suggested delays for known retryable failures: 1 minute, 5 minutes, 30 minutes, 2 hours. Make these configurable. LinkedIn applies application and member quotas, typically reset at midnight UTC. Check the app dashboard Analytics section for endpoint-specific quotas; do not hard-code universal quota assumptions.

Source: [LinkedIn rate limiting](https://learn.microsoft.com/en-us/linkedin/shared/api-guide/concepts/rate-limits).

## 13. Minimal TypeScript provider implementation

This core example demonstrates payload construction and safe result classification for the self-service article endpoint. It does not implement the surrounding OAuth callback, database, queue, encryption or full validation middleware; those belong in the existing application.

```ts
type Article = {
  title: string;
  summary: string;
  canonicalUrl: string;
  commentary: string;
};

type PublishResult =
  | { kind: "published"; postUrn: string }
  | { kind: "rejected"; status: number; retryAfter: string | null }
  | { kind: "unknown"; status?: number };

function buildUgcArticle(authorUrn: string, article: Article) {
  if (!authorUrn.startsWith("urn:li:person:")) {
    throw new Error("Expected a personal profile author URN");
  }

  const url = new URL(article.canonicalUrl);
  if (url.protocol !== "https:") {
    throw new Error("Blog URL must be HTTPS");
  }

  // Example app-side conservative caption limit; account for Unicode.
  // Validate against the current endpoint schema as well.
  if ([...article.commentary].length > 2800) {
    throw new Error("Caption exceeds the configured app limit");
  }

  return {
    author: authorUrn,
    lifecycleState: "PUBLISHED",
    specificContent: {
      "com.linkedin.ugc.ShareContent": {
        shareCommentary: { text: article.commentary },
        shareMediaCategory: "ARTICLE",
        media: [{
          status: "READY",
          originalUrl: url.toString(),
          title: { text: article.title },
          description: { text: article.summary },
        }],
      },
    },
    visibility: {
      "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC",
    },
  };
}

async function createArticleShare(
  accessToken: string,
  authorUrn: string,
  article: Article,
): Promise<PublishResult> {
  const payload = buildUgcArticle(authorUrn, article);
  let response: Response;

  // The caller must persist SENDING and an attempt ID first.
  try {
    response = await fetch("https://api.linkedin.com/v2/ugcPosts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
      redirect: "error",
    });
  } catch {
    return { kind: "unknown" };
  }

  if (response.status === 201) {
    const postUrn = response.headers.get("x-restli-id");
    if (postUrn) return { kind: "published", postUrn };
    return { kind: "unknown", status: 201 };
  }

  // Treat ambiguous status codes as unknown, not a safe create retry.
  if ([400, 401, 403, 404, 422, 429].includes(response.status)) {
    return {
      kind: "rejected",
      status: response.status,
      retryAfter: response.headers.get("retry-after"),
    };
  }

  return { kind: "unknown", status: response.status };
}
```

A worker should consume this result, persist status/URN atomically, handle reauthorization, and enqueue only safe retries. Error bodies can be captured separately after redaction for diagnosis; never log raw tokens or upload URLs.

### Suggested module layout

```text
src/
  integrations/
    linkedin/
      linkedin.config.ts
      linkedin.oauth.ts
      linkedin.client.ts
      linkedin.publisher.ts
      linkedin.media.ts
      linkedin.repository.ts
      linkedin.routes.ts
      linkedin.types.ts
      linkedin.worker.ts
      linkedin.test.ts
  events/
    blog-published.handler.ts
  jobs/
    publication-scheduler.ts
```

Use an interface such as SocialPublisher with author identification, publishing, optional update/delete, and capabilities so later providers (e.g. other social platforms) can implement the same contract without sharing provider-specific payloads.

## 14. Blog-to-LinkedIn content mapping

| Source | LinkedIn destination |
| --- | --- |
| Blog title | Linked article title or heading in commentary |
| Excerpt / summary | Article description and/or caption |
| Canonical public URL | Article source/originalUrl or text link |
| Cover image | Uploaded media URN (optional) |
| Cover alt text | Media alt text where supported |
| Blog tags | Optional curated hashtags |
| Blog ID | Internal deduplication key, not required remote data |
| Blog publication timestamp | Internal event/scheduling metadata |
| LinkedIn post URN | Publication ledger and View on LinkedIn link |

Default to a short description with a link back to the canonical blog. Do not post an entire arbitrarily long HTML article; strip markup safely, preserve paragraph breaks, normalize whitespace, check length, and support a manually written caption. A configurable conservative limit (e.g. 2,800 characters in the sample) is an application choice, not an assertion about all LinkedIn API limits. Verify field- and format-specific constraints with your chosen endpoint.

Make sure the blog URL is publicly reachable and returns an appropriate HTML response. Set canonical, Open Graph title, description and image metadata for normal link sharing. With versioned article creation, metadata must still be specified explicitly.

## 15. UX and configuration

### Settings: LinkedIn connection

- Connect LinkedIn, account name, linked status, expiration date.
- Reconnect when credentials expire; show actionable error details.
- Default post mode: text, article link, image.
- Enable/disable auto-posting (default off until setup is validated).
- Optional approval before publishing.
- Optional default hashtags and schedule.
- Disconnect with confirmation explaining that already published posts remain.

### Blog editor

- Checkbox: "Also publish to LinkedIn".
- LinkedIn caption and cover image preview.
- Publish now or scheduled time.
- Show publication status and external post link.
- Retry only safe failures; separate reconciliation action for uncertain outcomes.

Editing an already-published blog does not create a second LinkedIn post. Offer explicit updates where supported. Unpublishing a blog does not automatically delete the LinkedIn post; offer a separate confirmed action.

## 16. Security, privacy and reliability checklist

- Store client secret server-side and encrypt access/refresh tokens with authenticated encryption and managed keys.
- Use secure HTTPS callbacks, short-lived one-time OAuth state, session binding and CSRF protection.
- Use least-privilege scopes and verify the provider subject when reconnecting pending jobs.
- Use strict outbound timeouts, controlled retry policies, rate limits, and a queue dead-letter/reconciliation process.
- Restrict media downloads to trusted blog storage. If accepting remote URLs, guard against SSRF, redirects to internal hosts, huge files, unsupported MIME types, and decompression bombs. Do not pass bearer tokens to arbitrary URLs.
- Avoid logging access tokens, refresh tokens, authorization codes, signed media upload URLs, or unnecessary personal data.
- Respect LinkedIn platform terms, content rules and data-retention requirements. Use official APIs and authorized account access rather than password automation or scraping.
- Maintain records of consent, publication attempts, status changes and administrative actions. Set appropriate retention and deletion policies.
- Check blog visibility and connection status again immediately before dispatch.
- Configure alerts for repeated authorization failures, old queue records, UNKNOWN_OUTCOME, rising failures and approaching version sunset.

## 17. Testing strategy and acceptance criteria

| Test | Expected outcome |
| --- | --- |
| Connect valid member | Stored connection, required scopes and person URN |
| Wrong/expired/replayed OAuth state | Rejected without token exchange |
| Consent denied | Friendly error; previous connection not overwritten |
| Text share | 201 and stored external post URN |
| Article link share | Correct link, title and intended caption |
| Image share | Successful upload and correct rendered image |
| Invalid image | Appropriate error, no falsely reported success |
| Same event delivered twice | One default publication record |
| Concurrent workers | One outbound create attempt for the job |
| Draft or private blog | No public post |
| Scheduled post | No dispatch before due time |
| Expired token | Paused job; reconnect requested |
| Reconnect with different member | Old account's jobs not dispatched under new identity |
| 429 | Deferred retry respecting quota information |
| 403 | Failure/permission intervention, no infinite retry |
| Connection lost after create submitted | UNKNOWN_OUTCOME, no blind duplicate |
| Crash before create | Recover only if known safe |
| Crash after provider success before DB commit | Reconciliation workflow |
| Disconnect | Pending jobs paused; existing posts retained |
| Edit existing blog | No implicit repost |
| Delete action | Confirmation, authorized API operation, status recorded |

Start with mocked HTTP responses and database/worker concurrency tests. Then conduct a controlled smoke test using a consenting real account. The public API examples may create real posts; there is no assumed sandbox. Mark the test post clearly and delete it manually or through a supported endpoint when finished.

## 18. Implementation phases

1. **API feasibility:** Create developer app, enable required products, complete OAuth, fetch member identity, create controlled text/link share, record the returned URN. Confirm actual scope and endpoint access.
2. **Native integration:** Add connection persistence, encrypted tokens, admin OAuth routes and a provider client.
3. **Reliable processing:** Create the durable publication ledger, scheduler, worker, transactionally emitted event, deduplication and reconciliation behavior.
4. **Editor integration:** Add preview, opt-in, auto-publish configuration, status and history.
5. **Media and enhancements:** Test image handling and versioned API capabilities; add scheduling, optional updates/deletes and failure alerts.
6. **Release:** Run test matrix; enable auto-publish only after confirming token expiry, error handling and duplicate prevention work in the deployed environment.

## 19. Official references

- [LinkedIn Developer Portal](https://www.linkedin.com/developers/)
- [Getting Access to LinkedIn APIs](https://learn.microsoft.com/en-us/linkedin/shared/authentication/getting-access)
- [OAuth 2.0 Authorization Code Flow](https://learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow)
- [Sign In with LinkedIn using OpenID Connect](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2)
- [Programmatic refresh tokens](https://learn.microsoft.com/en-us/linkedin/shared/authentication/programmatic-refresh-tokens)
- [Share on LinkedIn](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin)
- [Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api?view=li-lms-2026-11)
- [Post Schema](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/post-api-schema)
- [Images API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api)
- [Assets API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/vector-asset-api)
- [Community Management API migration](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-api-migration-guide)
- [API Versioning](https://learn.microsoft.com/en-us/linkedin/marketing/versioning)
- [Supported versions and migrations](https://learn.microsoft.com/en-us/linkedin/marketing/integrations/migrations)
- [Rate limits](https://learn.microsoft.com/en-us/linkedin/shared/api-guide/concepts/rate-limits)

## 20. Key decisions before development

- Select personal profile publishing as the MVP; company pages and native LinkedIn articles are out of scope.
- Choose one tested provider path (self-service UGC or authorized versioned Posts API).
- Use native blog publication events rather than RSS when backend modification is possible.
- Keep blog content canonical, share a concise caption and backlink.
- Prefer database-backed durable jobs and a local publication ledger before adding extra infrastructure.
- Handle unavailable refresh and read scopes explicitly.
- Stop on ambiguous provider outcomes instead of guaranteeing impossible exactly-once delivery.

**Definition of done:** A consenting blog owner can connect LinkedIn, publish an article, reliably enqueue a corresponding feed post, see its status and external URN, recover from known failures, and avoid duplicate automatic publishing. Actual endpoint availability and live behavior must be validated with the owner's LinkedIn developer application before production rollout.
