// Verifies Clerk sessions on the Cloudflare Worker, resolves verified primary emails,
// handles short-lived token handshake refreshes, and validates safe admin return paths.
import { createClerkClient, verifyToken } from '@clerk/backend';
import { runtimeSetting } from '@/lib/runtime-env';

const CLOCK_SKEW_MS = 5_000;
const USER_EMAIL_CACHE_MS = 60_000;
const COOKIE_SESSION = '__session';
const COOKIE_CLIENT_UAT = '__client_uat';

export type ClerkConfig = {
  publishableKey: string;
  secretKey: string;
  frontendApi: string;
  issuer: string;
  adminOrigin: string;
  isDevelopment: boolean;
};

export type ClerkSessionResult =
  | { status: 'verified'; email: string; userId: string; sessionId?: string }
  | { status: 'unverified-email'; userId: string; sessionId?: string }
  | { status: 'needs-refresh' }
  | { status: 'signed-out' }
  | { status: 'misconfigured' };

type CachedUserEmail = {
  email?: string;
  verified: boolean;
  expiresAt: number;
};

const userEmailCache = new Map<string, CachedUserEmail>();
const cookieSuffixCache = new Map<string, string>();

const isLoopbackOrigin = (url: URL) =>
  url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost');

function decodeBase64(value: string): string | undefined {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  try {
    return atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, '='));
  } catch {
    return undefined;
  }
}

/** Parses a Clerk publishable key into its Frontend API hostname and environment flag. */
export function parseClerkPublishableKey(
  key: string | undefined,
): { frontendApi: string; isDevelopment: boolean } | undefined {
  if (!key) return undefined;
  const trimmed = key.trim();
  const isDevelopment = trimmed.startsWith('pk_test_');
  const isLive = trimmed.startsWith('pk_live_');
  if (!isDevelopment && !isLive) return undefined;
  const decoded = decodeBase64(trimmed.slice(8));
  if (!decoded || !decoded.endsWith('$')) return undefined;
  const host = decoded.slice(0, -1);
  // Frontend API must be a bare hostname with no path, query, credentials, or whitespace.
  if (!host || !/^[a-z0-9.-]+$/i.test(host) || !host.includes('.') || host.includes('..')) {
    return undefined;
  }
  return { frontendApi: host.toLowerCase(), isDevelopment };
}

function parseAdminOrigin(value: string | undefined, allowLoopback: boolean): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!URL.canParse(trimmed)) return undefined;
  const url = new URL(trimmed);
  if (url.username || url.password || url.search || url.hash) return undefined;
  if (url.pathname !== '/' && url.pathname !== '') return undefined;
  if (url.protocol === 'https:') return url.origin;
  if (allowLoopback && isLoopbackOrigin(url)) return url.origin;
  return undefined;
}

/**
 * Returns the validated Clerk runtime configuration, or undefined if any required setting is
 * missing or malformed. Callers must fail closed whenever this returns undefined.
 */
export function clerkConfig(): ClerkConfig | undefined {
  const publishableKey = runtimeSetting('CLERK_PUBLISHABLE_KEY')?.trim();
  const secretKey = runtimeSetting('CLERK_SECRET_KEY')?.trim();
  const parsedKey = parseClerkPublishableKey(publishableKey);
  if (!publishableKey || !parsedKey || !secretKey) return undefined;
  if (parsedKey.isDevelopment && !secretKey.startsWith('sk_test_')) return undefined;
  if (!parsedKey.isDevelopment && !secretKey.startsWith('sk_live_')) return undefined;
  if (secretKey.length < 16) return undefined;
  const adminOrigin = parseAdminOrigin(runtimeSetting('ADMIN_ORIGIN'), parsedKey.isDevelopment);
  if (!adminOrigin) return undefined;
  return {
    publishableKey,
    secretKey,
    frontendApi: parsedKey.frontendApi,
    issuer: `https://${parsedKey.frontendApi}`,
    adminOrigin,
    isDevelopment: parsedKey.isDevelopment,
  };
}

/**
 * Restricts post-sign-in return destinations to same-origin paths inside `/admin/`.
 * Rejects protocol-relative URLs, external origins, backslashes, path traversal, and control chars.
 */
export function safeAdminReturnPath(
  value: string | null | undefined,
  fallback = '/admin/',
): string {
  if (!value || typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.length > 512 ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    trimmed.includes('@') ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return fallback;
  }
  const base = 'https://admin.invalid';
  let parsed: URL;
  try {
    parsed = new URL(trimmed, base);
  } catch {
    return fallback;
  }
  if (parsed.origin !== base || parsed.username || parsed.password || parsed.hash) return fallback;
  // Reject dot-segments before normalization so `/admin/../login/` cannot sneak through.
  const rawPath = trimmed.split(/[?#]/, 1)[0];
  if (rawPath.split('/').some((segment) => segment === '.' || segment === '..')) return fallback;
  const pathname = parsed.pathname === '/admin' ? '/admin/' : parsed.pathname;
  if (!pathname.startsWith('/admin/')) return fallback;
  return `${pathname}${parsed.search}`;
}

function parseCookies(header: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!header) return map;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index <= 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name && !map.has(name)) map.set(name, value);
  }
  return map;
}

/** Computes Clerk's 8-character cookie suffix (SHA-1 base64url prefix of the publishable key). */
async function clerkCookieSuffix(publishableKey: string): Promise<string> {
  const cached = cookieSuffixCache.get(publishableKey);
  if (cached) return cached;
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(publishableKey));
  const binary = String.fromCharCode(...new Uint8Array(digest));
  const suffix = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').slice(0, 8);
  cookieSuffixCache.set(publishableKey, suffix);
  return suffix;
}

function hasActiveClientUat(cookies: Map<string, string>, suffix: string): boolean {
  const raw = cookies.get(`${COOKIE_CLIENT_UAT}_${suffix}`) ?? cookies.get(COOKIE_CLIENT_UAT);
  if (!raw || !/^\d+$/.test(raw)) return false;
  return Number(raw) > 0;
}

function extractSessionToken(cookies: Map<string, string>, suffix: string): string | undefined {
  return cookies.get(`${COOKIE_SESSION}_${suffix}`) || cookies.get(COOKIE_SESSION) || undefined;
}

function isExpiredError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const reason = (error as { reason?: unknown }).reason;
  if (reason === 'token-expired') return true;
  const message = error instanceof Error ? error.message.toLowerCase() : '';
  return message.includes('expired');
}

async function resolveVerifiedPrimaryEmailFromApi(
  config: ClerkConfig,
  userId: string,
): Promise<{ email?: string; verified: boolean }> {
  const cacheKey = `${config.publishableKey}:${userId}`;
  const cached = userEmailCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { email: cached.email, verified: cached.verified };
  }
  const client = createClerkClient({
    publishableKey: config.publishableKey,
    secretKey: config.secretKey,
  });
  const user = await client.users.getUser(userId);
  const primary = user.emailAddresses.find((entry) => entry.id === user.primaryEmailAddressId);
  const verified = primary?.verification?.status === 'verified';
  const email = verified ? primary.emailAddress.trim().toLowerCase() : undefined;
  const result = { email: email || undefined, verified: Boolean(verified && email) };
  userEmailCache.set(cacheKey, { ...result, expiresAt: Date.now() + USER_EMAIL_CACHE_MS });
  return result;
}

/**
 * Verifies the Clerk session JWT from cookies (signature, issuer, lifetime, authorized party)
 * and resolves the user's verified primary email. Never trusts an unverified email claim.
 */
export async function inspectClerkSession(source: Request | Headers): Promise<ClerkSessionResult> {
  const config = clerkConfig();
  if (!config) return { status: 'misconfigured' };

  const headers = source instanceof Request ? source.headers : source;
  const cookies = parseCookies(headers.get('cookie'));
  const suffix = await clerkCookieSuffix(config.publishableKey);
  const token = extractSessionToken(cookies, suffix);
  const clientActive = hasActiveClientUat(cookies, suffix);

  if (!token) {
    return clientActive ? { status: 'needs-refresh' } : { status: 'signed-out' };
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await verifyToken(token, {
      secretKey: config.secretKey,
      issuer: config.issuer,
      authorizedParties: [config.adminOrigin],
      clockSkewInMs: CLOCK_SKEW_MS,
    })) as Record<string, unknown>;
  } catch (error) {
    if (clientActive && isExpiredError(error)) return { status: 'needs-refresh' };
    return { status: 'signed-out' };
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const skewSeconds = Math.ceil(CLOCK_SKEW_MS / 1000);
  const userId = typeof payload.sub === 'string' && payload.sub.trim() ? payload.sub : undefined;
  const sessionId = typeof payload.sid === 'string' && payload.sid.trim() ? payload.sid : undefined;

  // Enforce issuer, authorized party (rejecting tokens with no azp), and lifetime explicitly.
  if (
    !userId ||
    payload.iss !== config.issuer ||
    payload.azp !== config.adminOrigin ||
    typeof payload.exp !== 'number' ||
    payload.exp + skewSeconds < nowSeconds ||
    (typeof payload.nbf === 'number' && payload.nbf - skewSeconds > nowSeconds)
  ) {
    return { status: 'signed-out' };
  }

  // Optional custom session-token claims (`email` + `email_verified`) avoid a Backend API call.
  // An explicit `email_verified: false` fails immediately; missing/unverified falls back to API.
  if (payload.email_verified === false) {
    return { status: 'unverified-email', userId, sessionId };
  }
  if (
    payload.email_verified === true &&
    typeof payload.email === 'string' &&
    payload.email.trim().length > 0
  ) {
    return {
      status: 'verified',
      email: payload.email.trim().toLowerCase(),
      userId,
      sessionId,
    };
  }

  try {
    const resolved = await resolveVerifiedPrimaryEmailFromApi(config, userId);
    if (!resolved.verified || !resolved.email) {
      return { status: 'unverified-email', userId, sessionId };
    }
    return { status: 'verified', email: resolved.email, userId, sessionId };
  } catch (error) {
    console.error('Unable to verify Clerk user primary email', error);
    return { status: 'signed-out' };
  }
}

/** Best-effort server-side revocation of the active Clerk session on sign-out. */
export async function revokeClerkSession(source: Request | Headers): Promise<void> {
  const config = clerkConfig();
  if (!config) return;
  const session = await inspectClerkSession(source);
  if (
    (session.status !== 'verified' && session.status !== 'unverified-email') ||
    !session.sessionId
  ) {
    return;
  }
  try {
    const client = createClerkClient({
      publishableKey: config.publishableKey,
      secretKey: config.secretKey,
    });
    await client.sessions.revokeSession(session.sessionId);
  } catch (error) {
    console.error('Unable to revoke Clerk session on sign-out', error);
  }
}

/** Builds Set-Cookie headers that expire Clerk session and client state cookies on this origin. */
export async function clearClerkCookieHeaders(request: Request, origin: string): Promise<string[]> {
  const secure = origin.startsWith('https://') ? '; Secure' : '';
  const names = new Set<string>([COOKIE_SESSION, COOKIE_CLIENT_UAT]);
  // Live instances set __client_uat on the parent of clerk.<domain>. A cookie set with a Domain
  // is only removed by the same Domain; leaving it would send /login/ back to the handshake.
  let cookieDomain: string | undefined;
  const config = clerkConfig();
  if (config) {
    if (!config.isDevelopment) cookieDomain = config.frontendApi.split('.').slice(1).join('.');
    const suffix = await clerkCookieSuffix(config.publishableKey);
    names.add(`${COOKIE_SESSION}_${suffix}`);
    names.add(`${COOKIE_CLIENT_UAT}_${suffix}`);
  }
  for (const name of parseCookies(request.headers.get('cookie')).keys()) {
    if (
      name.startsWith(`${COOKIE_SESSION}_`) ||
      name.startsWith(`${COOKIE_CLIENT_UAT}_`) ||
      name === '__clerk_db_jwt'
    ) {
      names.add(name);
    }
  }
  return Array.from(names).flatMap((name) => {
    const expired = `${name}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
    return cookieDomain ? [expired, `${expired}; Domain=${cookieDomain}`] : [expired];
  });
}

/**
 * Completes or initiates Clerk's browser handshake to refresh a short-lived `__session` cookie.
 * Always validates `next` as a safe same-origin `/admin/` path and clears stale `__client_uat`
 * on sign-out so the browser never loops between `/admin/` and the handshake route.
 */
export async function handleClerkHandshake(request: Request, origin: string): Promise<Response> {
  const url = new URL(request.url);
  const nextPath = safeAdminReturnPath(url.searchParams.get('next'));
  const loginUrl = new URL(`/login/?next=${encodeURIComponent(nextPath)}`, origin).toString();
  const config = clerkConfig();
  if (!config) {
    return new Response(null, {
      status: 303,
      headers: { Location: new URL('/login/?status=unavailable', origin).toString() },
    });
  }

  try {
    const client = createClerkClient({
      publishableKey: config.publishableKey,
      secretKey: config.secretKey,
    });
    const state = await client.authenticateRequest(request, {
      authorizedParties: [config.adminOrigin],
    });

    if (state.status === 'handshake') {
      const headers = new Headers(state.headers);
      headers.set('Cache-Control', 'no-store');
      return new Response(null, { status: 307, headers });
    }

    const headers = new Headers({ 'Cache-Control': 'no-store' });
    const setCookies =
      typeof state.headers.getSetCookie === 'function' ? state.headers.getSetCookie() : [];
    for (const cookie of setCookies) headers.append('Set-Cookie', cookie);

    if (state.isAuthenticated) {
      headers.set('Location', new URL(nextPath, origin).toString());
      return new Response(null, { status: 303, headers });
    }

    // Signed out: expire stale client_uat cookies so returning to /login/ never re-enters handshake.
    for (const cookie of await clearClerkCookieHeaders(request, origin)) {
      headers.append('Set-Cookie', cookie);
    }
    headers.set('Location', loginUrl);
    return new Response(null, { status: 303, headers });
  } catch (error) {
    console.error('Clerk handshake failed', error);
    const headers = new Headers({
      Location: loginUrl,
      'Cache-Control': 'no-store',
    });
    for (const cookie of await clearClerkCookieHeaders(request, origin)) {
      headers.append('Set-Cookie', cookie);
    }
    return new Response(null, { status: 303, headers });
  }
}

/** Clears per-isolate Clerk caches; used by unit tests. */
export function resetClerkCaches() {
  userEmailCache.clear();
  cookieSuffixCache.clear();
}
