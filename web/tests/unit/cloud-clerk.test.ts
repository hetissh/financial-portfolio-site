// Verifies Clerk session JWT verification, verified primary email resolution, D1 slot mapping,
// fail-closed config, sign-out revocation, handshake refresh, and safe admin return paths.
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createD1 } from './d1-fake';

const state = vi.hoisted(() => ({ d1: undefined as ReturnType<typeof createD1> | undefined }));
vi.mock('../../src/lib/cloud/bindings', () => ({ database: () => state.d1!.db }));

const {
  clerkConfig,
  handleClerkHandshake,
  inspectClerkSession,
  parseClerkPublishableKey,
  resetClerkCaches,
  safeAdminReturnPath,
} = await import('../../src/lib/cloud/clerk');
const { cloudAdmin, cloudPublicAdmins, cloudUpdateAdmin, resolveCloudAdmin } =
  await import('../../src/lib/cloud/admins');
const { POST: logout } = await import('../../src/app/api/admin-auth/logout/route.admin');
const { GET: handshake } = await import('../../src/app/api/admin-auth/clerk-handshake/route.admin');
const { GET: connectStart } = await import('../../src/app/admin/connect/start/route.admin');
const { registerClient } = await import('../../src/lib/mcp/grants');

const fapiHost = 'clerk.portfolio.example';
const publishableKey = `pk_live_${Buffer.from(`${fapiHost}$`).toString('base64')}`;
const secretKey = 'sk_live_test_fake_secret_key_for_unit_tests';
const adminOrigin = 'https://portfolio.example';
const issuer = `https://${fapiHost}`;

let keys: CryptoKeyPair;
let otherKeys: CryptoKeyPair;
let publicJwk: JsonWebKey & { kid: string; alg: string; use: string };
let fetchMock: ReturnType<typeof vi.fn>;

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

async function signJwt(
  claims: Record<string, unknown> = {},
  { kid = 'clerk-key-1', alg = 'RS256', cat = 'cl_B7d4PD111AAA', signer = keys.privateKey } = {},
) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${encode({ alg, kid, typ: 'JWT', cat })}.${encode({
    iss: issuer,
    sub: 'user_admin_1',
    sid: 'sess_123',
    azp: adminOrigin,
    exp: now + 60,
    iat: now,
    nbf: now,
    ...claims,
  })}`;
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    signer,
    new TextEncoder().encode(body),
  );
  return `${body}.${Buffer.from(signature).toString('base64url')}`;
}

const makeRequest = (cookie?: string, url = `${adminOrigin}/admin/`) =>
  new Request(url, {
    headers: {
      host: 'portfolio.example',
      ...(cookie ? { cookie } : {}),
    },
  });

function mockClerkApi({
  userResponse,
  revoked,
}: {
  userResponse?: Record<string, unknown>;
  revoked?: string[];
} = {}) {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith('/v1/jwks')) {
      return Response.json({ keys: [publicJwk] });
    }
    if (url.includes('/v1/users/')) {
      return Response.json(
        userResponse ?? {
          object: 'user',
          id: 'user_admin_1',
          primary_email_address_id: 'idn_primary',
          email_addresses: [
            {
              object: 'email_address',
              id: 'idn_primary',
              email_address: 'Admin@Example.com',
              verification: { status: 'verified' },
              linked_to: [],
            },
          ],
        },
      );
    }
    if (url.includes('/v1/sessions/') && url.endsWith('/revoke') && init?.method === 'POST') {
      revoked?.push(url);
      return Response.json({ id: 'sess_123', status: 'revoked' });
    }
    return new Response('Unexpected Clerk URL: ' + url, { status: 404 });
  });
}

beforeAll(async () => {
  const algorithm = {
    name: 'RSASSA-PKCS1-v1_5',
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: 'SHA-256',
  };
  keys = (await crypto.subtle.generateKey(algorithm, true, ['sign', 'verify'])) as CryptoKeyPair;
  otherKeys = (await crypto.subtle.generateKey(algorithm, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  publicJwk = {
    ...(await crypto.subtle.exportKey('jwk', keys.publicKey)),
    kid: 'clerk-key-1',
    alg: 'RS256',
    use: 'sig',
  };
});

beforeEach(() => {
  resetClerkCaches();
  state.d1 = createD1();
  state.d1.sqlite
    .prepare('INSERT INTO portfolio_profile (id, body) VALUES (1, ?)')
    .run(readFileSync('src/content/profile.json', 'utf8'));
  state.d1.sqlite
    .prepare('UPDATE portfolio_admins SET email = ? WHERE id = ?')
    .run('admin@example.com', 'admin-1');
  state.d1.sqlite
    .prepare('UPDATE portfolio_admins SET email = ? WHERE id = ?')
    .run('second@example.com', 'admin-2');

  vi.stubEnv('PORTFOLIO_ADMIN', '1');
  vi.stubEnv('PORTFOLIO_DATA_SOURCE', 'cloudflare');
  vi.stubEnv('CLERK_PUBLISHABLE_KEY', publishableKey);
  vi.stubEnv('CLERK_SECRET_KEY', secretKey);
  vi.stubEnv('ADMIN_ORIGIN', adminOrigin);

  fetchMock = mockClerkApi();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  state.d1?.sqlite.close();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Clerk session verification and D1 admin mapping', () => {
  it('accepts a valid session with verified custom email claims and maps to the active slot', async () => {
    const token = await signJwt({ email: 'Admin@Example.com', email_verified: true });
    const req = makeRequest(`__session=${token}`);
    const session = await inspectClerkSession(req);
    expect(session).toEqual({
      status: 'verified',
      email: 'admin@example.com',
      userId: 'user_admin_1',
      sessionId: 'sess_123',
    });
    const admin = await cloudAdmin(req);
    expect(admin?.id).toBe('admin-1');
  });

  it('resolves the verified primary email via Clerk Backend API when the default token has no email claim', async () => {
    const token = await signJwt();
    const req = makeRequest(`__session=${token}`);
    const result = await resolveCloudAdmin(req);
    expect(result.status).toBe('active');
    if (result.status === 'active') expect(result.admin.id).toBe('admin-1');
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('/v1/users/user_admin_1')),
    ).toBe(true);
  });

  it('rejects bad signature, tampered payload, alg none, non-session token category, and malformed tokens', async () => {
    const valid = await signJwt({ email: 'admin@example.com', email_verified: true });
    const [header, , signature] = valid.split('.');
    const forged = await signJwt(
      { email: 'admin@example.com', email_verified: true },
      { signer: otherKeys.privateKey },
    );
    const nonSession = await signJwt(
      { email: 'admin@example.com', email_verified: true },
      { cat: 'cl_B7d4PD333AAA' },
    );
    const tampered = `${header}.${encode({ iss: issuer, sub: 'user_admin_1', azp: adminOrigin, email: 'admin@example.com', email_verified: true })}.${signature}`;
    const unsigned = `${encode({ alg: 'none', kid: 'clerk-key-1', typ: 'JWT', cat: 'cl_B7d4PD111AAA' })}.${encode({ iss: issuer, sub: 'user_admin_1', azp: adminOrigin })}.e30`;

    for (const candidate of [forged, nonSession, tampered, unsigned, 'not-a-jwt']) {
      const req = makeRequest(`__session=${candidate}`);
      expect(await inspectClerkSession(req)).toEqual({ status: 'signed-out' });
      expect(await cloudAdmin(req)).toBeUndefined();
    }
  });

  it('rejects wrong issuer, wrong authorized party, and missing authorized party', async () => {
    const wrongIssuer = await signJwt({
      iss: 'https://other.clerk.accounts.dev',
      email: 'admin@example.com',
      email_verified: true,
    });
    const wrongParty = await signJwt({
      azp: 'https://evil.example',
      email: 'admin@example.com',
      email_verified: true,
    });
    const missingParty = await signJwt({
      azp: undefined,
      email: 'admin@example.com',
      email_verified: true,
    });

    for (const candidate of [wrongIssuer, wrongParty, missingParty]) {
      const req = makeRequest(`__session=${candidate}`);
      expect(await inspectClerkSession(req)).toEqual({ status: 'signed-out' });
      expect(await cloudAdmin(req)).toBeUndefined();
    }
  });

  it('rejects expired and not-yet-valid tokens, and signals refresh when __client_uat is active', async () => {
    const now = Math.floor(Date.now() / 1000);
    const expired = await signJwt({ exp: now - 120, iat: now - 180, nbf: now - 180 });
    const future = await signJwt({ nbf: now + 300, exp: now + 360 });

    expect(await inspectClerkSession(makeRequest(`__session=${expired}`))).toEqual({
      status: 'signed-out',
    });
    expect(await inspectClerkSession(makeRequest(`__session=${future}`))).toEqual({
      status: 'signed-out',
    });

    // Expired short-lived token with active __client_uat triggers handshake refresh on pages,
    // while still denying API access (cloudAdmin returns undefined).
    const staleWithClient = makeRequest(`__session=${expired}; __client_uat=${now}`);
    expect(await inspectClerkSession(staleWithClient)).toEqual({ status: 'needs-refresh' });
    expect(await resolveCloudAdmin(staleWithClient)).toEqual({ status: 'needs-refresh' });
    expect(await cloudAdmin(staleWithClient)).toBeUndefined();

    // Missing __session with active __client_uat also signals refresh.
    expect(await inspectClerkSession(makeRequest(`__client_uat=${now}`))).toEqual({
      status: 'needs-refresh',
    });
    // __client_uat=0 means signed out.
    expect(await inspectClerkSession(makeRequest('__client_uat=0'))).toEqual({
      status: 'signed-out',
    });
  });

  it('never trusts an unverified email in claims or from the Clerk Backend API', async () => {
    const unverifiedClaim = await signJwt({
      email: 'admin@example.com',
      email_verified: false,
    });
    const claimResult = await resolveCloudAdmin(makeRequest(`__session=${unverifiedClaim}`));
    expect(claimResult).toEqual({
      status: 'unauthorized',
      reason: 'unverified-email',
      sessionId: 'sess_123',
    });
    expect(await cloudAdmin(makeRequest(`__session=${unverifiedClaim}`))).toBeUndefined();

    // Claim has email without email_verified: true -> falls back to API and still rejects unverified primary.
    fetchMock = mockClerkApi({
      userResponse: {
        object: 'user',
        id: 'user_admin_1',
        primary_email_address_id: 'idn_primary',
        email_addresses: [
          {
            object: 'email_address',
            id: 'idn_primary',
            email_address: 'admin@example.com',
            verification: { status: 'unverified' },
            linked_to: [],
          },
          {
            object: 'email_address',
            id: 'idn_secondary',
            email_address: 'second@example.com',
            verification: { status: 'verified' },
            linked_to: [],
          },
        ],
      },
    });
    vi.stubGlobal('fetch', fetchMock);
    const partialClaim = await signJwt({ email: 'admin@example.com' });
    const apiResult = await resolveCloudAdmin(makeRequest(`__session=${partialClaim}`));
    expect(apiResult).toEqual({
      status: 'unauthorized',
      reason: 'unverified-email',
      sessionId: 'sess_123',
    });
    expect(await cloudAdmin(makeRequest(`__session=${partialClaim}`))).toBeUndefined();
  });

  it('rejects a signed-in user whose verified primary email is not in either D1 slot', async () => {
    const token = await signJwt({ email: 'stranger@example.com', email_verified: true });
    const req = makeRequest(`__session=${token}`);
    expect(await resolveCloudAdmin(req)).toEqual({
      status: 'unauthorized',
      email: 'stranger@example.com',
      reason: 'unknown-email',
      sessionId: 'sess_123',
    });
    expect(await cloudAdmin(req)).toBeUndefined();
  });

  it('distinguishes and refuses a disabled D1 admin slot', async () => {
    const [, second] = await cloudPublicAdmins();
    await cloudUpdateAdmin('admin-1', 'admin-2', {
      name: second.name,
      status: 'disabled',
      updatedAt: second.updatedAt,
    });
    const token = await signJwt({ email: 'second@example.com', email_verified: true });
    const req = makeRequest(`__session=${token}`);
    expect(await resolveCloudAdmin(req)).toEqual({
      status: 'disabled',
      email: 'second@example.com',
      sessionId: 'sess_123',
    });
    expect(await cloudAdmin(req)).toBeUndefined();
  });

  it('fails closed when Clerk settings are missing or inconsistent', async () => {
    const token = await signJwt({ email: 'admin@example.com', email_verified: true });
    const req = makeRequest(`__session=${token}`);

    for (const [name, value] of [
      ['CLERK_PUBLISHABLE_KEY', ''],
      ['CLERK_PUBLISHABLE_KEY', 'pk_live_not_valid'],
      ['CLERK_SECRET_KEY', ''],
      ['CLERK_SECRET_KEY', 'sk_test_mismatch_with_live_pk'],
      ['ADMIN_ORIGIN', ''],
      ['ADMIN_ORIGIN', 'http://portfolio.example'],
    ] as const) {
      vi.stubEnv(name, value);
      expect(clerkConfig()).toBeUndefined();
      expect(await inspectClerkSession(req)).toEqual({ status: 'misconfigured' });
      expect(await resolveCloudAdmin(req)).toEqual({ status: 'misconfigured' });
      expect(await cloudAdmin(req)).toBeUndefined();
      vi.stubEnv('CLERK_PUBLISHABLE_KEY', publishableKey);
      vi.stubEnv('CLERK_SECRET_KEY', secretKey);
      vi.stubEnv('ADMIN_ORIGIN', adminOrigin);
    }

    expect(parseClerkPublishableKey('pk_live_bad')).toBeUndefined();
    expect(parseClerkPublishableKey(publishableKey)).toEqual({
      frontendApi: fapiHost,
      isDevelopment: false,
    });
  });
});

describe('safeAdminReturnPath', () => {
  it('accepts safe same-origin /admin/ paths and normalizes /admin', () => {
    expect(safeAdminReturnPath('/admin')).toBe('/admin/');
    expect(safeAdminReturnPath('/admin/')).toBe('/admin/');
    expect(safeAdminReturnPath('/admin/connect/')).toBe('/admin/connect/');
    expect(safeAdminReturnPath('/admin/research/note-01/?tab=cover')).toBe(
      '/admin/research/note-01/?tab=cover',
    );
  });

  it.each([
    undefined,
    null,
    '',
    '/',
    '/login/',
    'admin/connect/',
    '//evil.example/admin/',
    'https://evil.example/admin/',
    '/\\evil.example/admin/',
    'javascript:alert(1)',
    '/admin/../login/',
    '/admin/%2e%2e/login/',
    '/admin/#frag',
    '/admin/@evil',
    '/admin/\r\nSet-Cookie: a=b',
  ])('falls back to /admin/ for unsafe return path %s', (value) => {
    expect(safeAdminReturnPath(value)).toBe('/admin/');
  });
});

describe('cloud sign-out and handshake routes', () => {
  it('revokes the Clerk session, clears cookies, and redirects home on same-origin POST logout', async () => {
    const revoked: string[] = [];
    fetchMock = mockClerkApi({ revoked });
    vi.stubGlobal('fetch', fetchMock);
    const token = await signJwt({ email: 'admin@example.com', email_verified: true });
    const req = new Request(`${adminOrigin}/api/admin-auth/logout/`, {
      method: 'POST',
      headers: {
        host: 'portfolio.example',
        origin: adminOrigin,
        cookie: `__session=${token}; __client_uat=1700000000; __session_deadbeef=${token}`,
      },
    });
    const res = await logout(req);
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`${adminOrigin}/`);
    expect(revoked).toHaveLength(1);
    expect(revoked[0]).toContain('/v1/sessions/sess_123/revoke');
    const cookies = res.headers.getSetCookie();
    expect(cookies.some((c) => c.startsWith('__session=;') && c.includes('Max-Age=0'))).toBe(true);
    expect(cookies.some((c) => c.startsWith('__client_uat=;') && c.includes('Max-Age=0'))).toBe(
      true,
    );
    expect(
      cookies.some((c) => c.startsWith('__session_deadbeef=;') && c.includes('Max-Age=0')),
    ).toBe(true);
    // Clerk sets the live __client_uat cookie on the parent domain, so it is expired there too.
    expect(
      cookies.some((c) => c.startsWith('__client_uat=;') && c.endsWith('Domain=portfolio.example')),
    ).toBe(true);
  });

  it('blocks cross-origin POST logout without revoking the session', async () => {
    const revoked: string[] = [];
    fetchMock = mockClerkApi({ revoked });
    vi.stubGlobal('fetch', fetchMock);
    const token = await signJwt({ email: 'admin@example.com', email_verified: true });
    const req = new Request(`${adminOrigin}/api/admin-auth/logout/`, {
      method: 'POST',
      headers: {
        host: 'portfolio.example',
        origin: 'https://evil.example',
        cookie: `__session=${token}`,
      },
    });
    const res = await logout(req);
    expect(res.status).toBe(403);
    expect(revoked).toHaveLength(0);
  });

  it('redirects back to a sanitized next path on valid handshake and fails safely when signed out', async () => {
    const token = await signJwt({ email: 'admin@example.com', email_verified: true });
    const signedIn = await handleClerkHandshake(
      makeRequest(
        `__session=${token}; __client_uat=1700000000`,
        `${adminOrigin}/api/admin-auth/clerk-handshake/?next=%2Fadmin%2Fconnect%2F`,
      ),
      adminOrigin,
    );
    expect(signedIn.status).toBe(303);
    expect(signedIn.headers.get('location')).toBe(`${adminOrigin}/admin/connect/`);

    // Unsafe `next` is sanitized back to `/admin/` even when signed out or misconfigured.
    const unsafeSignedOut = await handshake(
      makeRequest(
        '__client_uat=0',
        `${adminOrigin}/api/admin-auth/clerk-handshake/?next=%2F%2Fevil.example%2Fsteal`,
      ),
    );
    expect(unsafeSignedOut.status).toBe(303);
    expect(unsafeSignedOut.headers.get('location')).toBe(`${adminOrigin}/login/?next=%2Fadmin%2F`);
    expect(
      unsafeSignedOut.headers
        .getSetCookie()
        .some((c) => c.startsWith('__client_uat=;') && c.includes('Max-Age=0')),
    ).toBe(true);
  });

  it('preserves /admin/connect/ as the return path for MCP OAuth approval in cloud mode', async () => {
    state.d1!.sqlite.exec(readFileSync('cloudflare/migrations/0005_mcp_agents.sql', 'utf8'));
    const client = await registerClient({
      client_name: 'Test Agent',
      redirect_uris: ['http://127.0.0.1:4321/callback'],
    });
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: client.id,
      redirect_uri: 'http://127.0.0.1:4321/callback',
      code_challenge: 'A'.repeat(43),
      code_challenge_method: 'S256',
      state: 'state-1',
    });
    const startUrl = `${adminOrigin}/admin/connect/start/?${params.toString()}`;

    const signedOut = await connectStart(makeRequest(undefined, startUrl));
    expect(signedOut.status).toBe(303);
    expect(signedOut.headers.get('location')).toBe(
      `${adminOrigin}/login/?next=%2Fadmin%2Fconnect%2F`,
    );
    expect(signedOut.headers.get('set-cookie')).toContain('portfolio_agent_request=');

    const token = await signJwt({ email: 'admin@example.com', email_verified: true });
    const signedIn = await connectStart(makeRequest(`__session=${token}`, startUrl));
    expect(signedIn.status).toBe(303);
    expect(signedIn.headers.get('location')).toBe(`${adminOrigin}/admin/connect/`);
  });
});
