// Checks the LinkedIn OAuth contract without using real credentials or making network calls.
import { afterEach, expect, it, vi } from 'vitest';
import { exchangeLinkedInCode, linkedinAuthorizationUrl } from '../../src/lib/linkedin/oauth';

const config = {
  clientId: 'test-client',
  clientSecret: 'test-client-value',
  redirectUri: 'https://portfolio.example/admin/api/integrations/linkedin/callback/',
};
const grant = {
  access_token: 'test-access-value',
  expires_in: 3600,
  scope: 'openid%20profile%20w_member_social',
};

afterEach(() => vi.unstubAllGlobals());

it('requests only member identity and posting permissions', () => {
  const url = linkedinAuthorizationUrl(config, 'test-state');
  expect(url.origin + url.pathname).toBe('https://www.linkedin.com/oauth/v2/authorization');
  expect(Object.fromEntries(url.searchParams)).toEqual({
    response_type: 'code',
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    state: 'test-state',
    scope: 'openid profile w_member_social',
  });
});

it('exchanges the code and resolves the author with the granted access token', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(grant))
    .mockResolvedValueOnce(Response.json({ sub: 'member-123', name: 'Example Author' }));
  vi.stubGlobal('fetch', fetcher);

  await expect(exchangeLinkedInCode(config, 'test-code', 0)).resolves.toEqual({
    memberUrn: 'urn:li:person:member-123',
    memberName: 'Example Author',
    accessToken: grant.access_token,
    expiresAt: '1970-01-01T01:00:00.000Z',
  });
  const [url, request] = fetcher.mock.calls[0];
  expect(url).toBe('https://www.linkedin.com/oauth/v2/accessToken');
  expect(request).toMatchObject({ method: 'POST', cache: 'no-store', redirect: 'manual' });
  expect(Object.fromEntries(request?.body as URLSearchParams)).toEqual({
    grant_type: 'authorization_code',
    code: 'test-code',
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
  });
  expect(fetcher).toHaveBeenLastCalledWith(
    'https://api.linkedin.com/v2/userinfo',
    expect.objectContaining({
      headers: { Authorization: 'Bearer test-access-value' },
      redirect: 'manual',
    }),
  );
});

it('accepts a comma-separated scope list', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ ...grant, scope: 'openid,profile,w_member_social' }))
    .mockResolvedValueOnce(Response.json({ sub: 'member-123', name: 'Example Author' }));
  vi.stubGlobal('fetch', fetcher);
  await expect(exchangeLinkedInCode(config, 'test-code')).resolves.toMatchObject({
    memberName: 'Example Author',
  });
});

it.each([
  [
    new Response(null, { status: 307, headers: { Location: 'https://elsewhere.example/' } }),
    'could not complete authorization',
  ],
  [Response.json({ ...grant, scope: 'openid profile' }), 'required posting permissions'],
  [Response.json({ ...grant, expires_in: -1 }), 'invalid authorization response'],
  [
    Response.json({ error_description: 'test-private-provider-message' }, { status: 400 }),
    'could not complete authorization',
  ],
])('rejects unusable grants before requesting the member profile', async (response, message) => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetcher);

  await expect(exchangeLinkedInCode(config, 'test-code')).rejects.toThrow(message);
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('accepts an implicit grant of the requested scopes and rejects an invalid member identifier', async () => {
  const token = { access_token: grant.access_token, expires_in: grant.expires_in };
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(token))
    .mockResolvedValueOnce(Response.json({ sub: 'not a member id', name: 'Example Author' }));
  vi.stubGlobal('fetch', fetcher);

  await expect(exchangeLinkedInCode(config, 'test-code')).rejects.toThrow(
    'LinkedIn returned an invalid member profile.',
  );
  expect(fetcher).toHaveBeenCalledTimes(2);
});
