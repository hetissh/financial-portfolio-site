// Verifies the Cloudflare Access JWT that Access adds to requests it lets through.
// The Worker must not trust Access headers alone: anyone who can reach workers.dev directly
// could forge them, so the signature, issuer, audience and lifetime are all checked here.
// Access only injects the header on protected paths; the CF_Authorization cookie carries the
// same signed token to unprotected paths such as /media/, where admins preview drafts.
import { runtimeSetting } from '@/lib/runtime-env';

export const ACCESS_JWT_HEADER = 'cf-access-jwt-assertion';
export const ACCESS_COOKIE = 'CF_Authorization';
const CLOCK_SKEW_SECONDS = 60;
const CERT_CACHE_MS = 60 * 60_000;
const CERT_REFETCH_MS = 5 * 60_000;

type Jwk = JsonWebKey & { kid?: string };
type Claims = {
  aud?: string | string[];
  iss?: string;
  exp?: number;
  nbf?: number;
  iat?: number;
  email?: unknown;
  type?: string;
};

let certCache:
  { team: string; keys: Map<string, CryptoKey>; expires: number; fetched: number } | undefined;

export function accessConfig() {
  const team = runtimeSetting('ACCESS_TEAM_DOMAIN');
  const audience = runtimeSetting('ACCESS_AUD');
  if (!team || !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(team))
    throw new Error('ACCESS_TEAM_DOMAIN must be <team>.cloudflareaccess.com.');
  if (!audience || !/^[a-f0-9]{64}$/.test(audience))
    throw new Error('ACCESS_AUD must be the Access application audience tag.');
  return { team, audience };
}

function base64UrlBytes(value: string) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function base64UrlJson(value: string): unknown {
  return JSON.parse(new TextDecoder().decode(base64UrlBytes(value)));
}

async function loadKeys(team: string) {
  const response = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!response.ok) throw new Error(`Access certificates unavailable (${response.status}).`);
  const body = (await response.json()) as { keys?: Jwk[] };
  const keys = new Map<string, CryptoKey>();
  for (const jwk of body.keys ?? []) {
    if (!jwk.kid || jwk.kty !== 'RSA') continue;
    keys.set(
      jwk.kid,
      await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify'],
      ),
    );
  }
  certCache = { team, keys, expires: Date.now() + CERT_CACHE_MS, fetched: Date.now() };
  return keys;
}

// Access rotates signing keys, so an unknown key ID triggers a refetch. The refetch is
// rate-limited so tokens with made-up key IDs cannot make every request fetch certificates.
async function signingKey(team: string, kid: string) {
  const cache = certCache?.team === team ? certCache : undefined;
  if (!cache || cache.expires <= Date.now()) return (await loadKeys(team)).get(kid);
  const key = cache.keys.get(kid);
  if (key || Date.now() - cache.fetched < CERT_REFETCH_MS) return key;
  return (await loadKeys(team)).get(kid);
}

/** Returns the verified, lower-cased email for a valid Access token, otherwise undefined. */
function accessToken(headers: Headers) {
  const header = headers.get(ACCESS_JWT_HEADER);
  if (header) return header;
  for (const pair of (headers.get('cookie') ?? '').split(';')) {
    const [name, ...value] = pair.trim().split('=');
    if (name === ACCESS_COOKIE) return value.join('=');
  }
}

// Accepts a route handler's Request or the Headers from next/headers in server components.
export async function verifiedAccessEmail(source: Request | Headers): Promise<string | undefined> {
  const token = accessToken(source instanceof Request ? source.headers : source);
  if (!token) return;
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return;
  const { team, audience } = accessConfig();
  let header: { alg?: string; kid?: string };
  let claims: Claims;
  try {
    header = base64UrlJson(parts[0]) as typeof header;
    claims = base64UrlJson(parts[1]) as Claims;
  } catch {
    return;
  }
  if (header.alg !== 'RS256' || !header.kid) return;
  const key = await signingKey(team, header.kid);
  if (!key) return;
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    base64UrlBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!valid) return;
  const nowSeconds = Math.floor(Date.now() / 1000);
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (
    claims.iss !== `https://${team}` ||
    !audiences.includes(audience) ||
    typeof claims.exp !== 'number' ||
    claims.exp + CLOCK_SKEW_SECONDS < nowSeconds ||
    (typeof claims.nbf === 'number' && claims.nbf - CLOCK_SKEW_SECONDS > nowSeconds) ||
    (claims.type !== undefined && claims.type !== 'app') ||
    typeof claims.email !== 'string'
  )
    return;
  return claims.email.trim().toLowerCase();
}

/** Clears the cached Access signing keys; used by tests. */
export function resetAccessKeyCache() {
  certCache = undefined;
}
