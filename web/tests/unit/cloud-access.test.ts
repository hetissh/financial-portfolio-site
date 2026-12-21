// Verifies that only correctly signed, current Access tokens for this application are accepted.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACCESS_COOKIE,
  ACCESS_JWT_HEADER,
  resetAccessKeyCache,
  verifiedAccessEmail,
} from '../../src/lib/cloud/access';

const team = 'example-team.cloudflareaccess.com';
const audience = 'a'.repeat(64);
let keys: CryptoKeyPair;
let otherKeys: CryptoKeyPair;
let fetchMock: ReturnType<typeof vi.fn>;

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
async function token(
  claims: Record<string, unknown> = {},
  { kid = 'key-1', alg = 'RS256', signer = keys.privateKey } = {},
) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${encode({ alg, kid })}.${encode({
    aud: [audience],
    iss: `https://${team}`,
    exp: now + 600,
    iat: now,
    nbf: now,
    email: 'Admin@Example.com',
    type: 'app',
    ...claims,
  })}`;
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    signer,
    new TextEncoder().encode(body),
  );
  return `${body}.${Buffer.from(signature).toString('base64url')}`;
}
const request = (headers: Record<string, string>) =>
  new Request('https://site.example/admin/', { headers });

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
});

beforeEach(async () => {
  resetAccessKeyCache();
  vi.stubEnv('ACCESS_TEAM_DOMAIN', team);
  vi.stubEnv('ACCESS_AUD', audience);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'key-1' };
  fetchMock = vi.fn(async () => Response.json({ keys: [jwk] }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Cloudflare Access token verification', () => {
  it('accepts a valid token from the Access header and normalizes the email', async () => {
    expect(await verifiedAccessEmail(request({ [ACCESS_JWT_HEADER]: await token() }))).toBe(
      'admin@example.com',
    );
    expect(fetchMock).toHaveBeenCalledWith(`https://${team}/cdn-cgi/access/certs`);
  });

  it('accepts the CF_Authorization cookie on paths Access does not front', async () => {
    const cookie = `theme=dark; ${ACCESS_COOKIE}=${await token()}`;
    expect(await verifiedAccessEmail(request({ cookie }))).toBe('admin@example.com');
  });

  it('rejects a missing token', async () => {
    expect(await verifiedAccessEmail(request({}))).toBeUndefined();
  });

  it.each([
    ['another application audience', { aud: ['b'.repeat(64)] }],
    ['another issuer', { iss: 'https://other.cloudflareaccess.com' }],
    ['an expired token', { exp: Math.floor(Date.now() / 1000) - 3600 }],
    ['a token not yet valid', { nbf: Math.floor(Date.now() / 1000) + 3600 }],
    ['a service token without an email', { email: undefined }],
    ['a non-application token', { type: 'org' }],
  ])('rejects %s', async (_label, claims) => {
    expect(
      await verifiedAccessEmail(request({ [ACCESS_JWT_HEADER]: await token(claims) })),
    ).toBeUndefined();
  });

  it('rejects a token signed by another key, a tampered payload, and alg none', async () => {
    const forged = await token({}, { signer: otherKeys.privateKey });
    const [header, , signature] = (await token()).split('.');
    const tampered = `${header}.${encode({ email: 'attacker@example.com' })}.${signature}`;
    const unsigned = `${encode({ alg: 'none', kid: 'key-1' })}.${encode({ email: 'x@y.z' })}.e30`;
    for (const value of [forged, tampered, unsigned, 'not-a-jwt'])
      expect(await verifiedAccessEmail(request({ [ACCESS_JWT_HEADER]: value }))).toBeUndefined();
  });

  it('does not refetch certificates for every unknown key ID', async () => {
    await verifiedAccessEmail(request({ [ACCESS_JWT_HEADER]: await token() }));
    for (const kid of ['made-up-1', 'made-up-2', 'made-up-3'])
      await verifiedAccessEmail(request({ [ACCESS_JWT_HEADER]: await token({}, { kid }) }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fails closed when Access settings are missing', async () => {
    vi.stubEnv('ACCESS_AUD', '');
    await expect(
      verifiedAccessEmail(request({ [ACCESS_JWT_HEADER]: await token() })),
    ).rejects.toThrow('ACCESS_AUD');
  });
});
