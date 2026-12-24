// Runs the LinkedIn admin routes against the real migrations with a fake LinkedIn.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createD1 } from './d1-fake';

const state = vi.hoisted(() => ({
  store: undefined as ReturnType<typeof createD1> | undefined,
  cloud: true,
  sameOrigin: true,
  admin: undefined as { id: string; authVersion: number } | undefined,
}));
vi.mock('../../src/lib/cloud/bindings', () => ({ database: () => state.store!.db }));
vi.mock('../../src/lib/admin/auth', () => ({
  cloudAdminEnabled: () => state.cloud,
  requireAdminRequestAsync: async () =>
    state.admin ? undefined : Response.json({ message: 'Sign in.' }, { status: 401 }),
  adminFromRequestAsync: async () => state.admin,
  sameOrigin: () => state.sameOrigin,
  smallJson: (request: Request) => request.json(),
}));

const base = '../../src/app/admin/api/integrations/linkedin';
const { PUT: settings } = await import(`${base}/settings/route.admin`);
const { POST: start } = await import(`${base}/start/route.admin`);
const { GET: callback } = await import(`${base}/callback/route.admin`);
const { POST: disconnect } = await import(`${base}/disconnect/route.admin`);
const { readLinkedInStatus, openToken } = await import('../../src/lib/linkedin/connection');

const origin = 'https://portfolio.example';
const api = `${origin}/admin/api/integrations/linkedin`;
const tokenKey = Buffer.alloc(32, 7).toString('base64');
const accessToken = 'test-access-value';
const one = { id: 'admin-1', authVersion: 1 };
const two = { id: 'admin-2', authVersion: 1 };

const post = (path: string) => new Request(`${api}/${path}/`, { method: 'POST' });
const turn = (enabled: unknown) =>
  settings(new Request(`${api}/settings/`, { method: 'PUT', body: JSON.stringify({ enabled }) }));
const rows = () => state.store!.sqlite.prepare('SELECT * FROM linkedin_connection').all();

/** Starts sign-in and returns the callback request LinkedIn would send the same browser to. */
async function begin(query: Record<string, string> = { code: 'test-code' }) {
  const response = await start(post('start'));
  expect(response.status).toBe(200);
  const url = new URL((await response.json()).url);
  const cookie = response.headers.get('set-cookie')!;
  const target = new URL(url.searchParams.get('redirect_uri')!);
  target.search = new URLSearchParams({
    ...query,
    state: url.searchParams.get('state')!,
  }).toString();
  return { cookie, target, request: new Request(target, { headers: { cookie } }) };
}

function linkedinAnswers(name = 'Example Author') {
  const fetcher = vi.fn<typeof fetch>(async (url) =>
    String(url).includes('userinfo')
      ? Response.json({ sub: 'member-123', name })
      : Response.json({ access_token: accessToken, expires_in: 5_184_000 }),
  );
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

beforeEach(() => {
  state.store?.sqlite.close();
  state.store = createD1();
  for (const file of ['0002_linkedin_oauth', '0003_linkedin_connection'])
    state.store.sqlite.exec(readFileSync(`cloudflare/migrations/${file}.sql`, 'utf8'));
  Object.assign(state, { cloud: true, sameOrigin: true, admin: one });
  vi.stubEnv('LINKEDIN_CLIENT_ID', 'test-client');
  vi.stubEnv('LINKEDIN_CLIENT_SECRET', 'test-client-value');
  vi.stubEnv('LINKEDIN_TOKEN_KEY', tokenKey);
  vi.stubEnv('ADMIN_ORIGIN', `${origin}/`);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('is off by default, with every route but the switch hidden and nothing sent to LinkedIn', async () => {
  const fetcher = linkedinAnswers();
  expect(await readLinkedInStatus()).toEqual({
    enabled: false,
    configured: true,
    connection: null,
  });
  for (const response of [
    await start(post('start')),
    await callback(new Request(`${api}/callback/?code=x&state=y`)),
    await disconnect(post('disconnect')),
  ])
    expect(response.status).toBe(404);
  expect(fetcher).not.toHaveBeenCalled();
});

it('hides every route in the local admin', async () => {
  state.cloud = false;
  expect((await turn(true)).status).toBe(404);
  expect((await start(post('start'))).status).toBe(404);
});

it('refuses signed-out and cross-origin changes, and an invalid switch value', async () => {
  expect((await turn('yes')).status).toBe(400);
  state.sameOrigin = false;
  expect((await turn(true)).status).toBe(403);
  state.admin = undefined;
  expect((await turn(true)).status).toBe(401);
  expect((await readLinkedInStatus()).enabled).toBe(false);
});

it('connects, storing the token only in encrypted form', async () => {
  linkedinAnswers();
  expect((await turn(true)).status).toBe(200);
  const { cookie, target, request } = await begin();
  expect(target.origin + target.pathname).toBe(`${api}/callback/`);
  expect(cookie).toMatch(/HttpOnly; Secure; SameSite=Lax$/);

  const response = await callback(request);
  expect(response.status).toBe(303);
  expect(response.headers.get('location')).toBe('/admin/admins/?linkedin=connected');
  expect(response.headers.get('set-cookie')).toContain('Max-Age=0');

  const [row] = rows() as Record<string, string>[];
  expect(JSON.stringify(row)).not.toContain(accessToken);
  await expect(openToken(tokenKey, row.member_urn, row.sealed_token)).resolves.toBe(accessToken);
  await expect(openToken(tokenKey, 'urn:li:person:other', row.sealed_token)).rejects.toThrow();
  await expect(
    openToken(Buffer.alloc(32, 8).toString('base64'), row.member_urn, row.sealed_token),
  ).rejects.toThrow();

  const status = await readLinkedInStatus();
  expect(status.connection).toMatchObject({
    memberName: 'Example Author',
    connectedBy: 'admin-1',
    expired: false,
  });
  expect(JSON.stringify(status)).not.toContain(row.sealed_token);
  expect((await readLinkedInStatus(Date.now() + 61 * 86_400_000)).connection?.expired).toBe(true);
});

it('rejects a replayed callback and one from another browser before contacting LinkedIn', async () => {
  const fetcher = linkedinAnswers();
  await turn(true);
  const { target, request } = await begin();
  const elsewhere = await callback(new Request(target));
  expect(elsewhere.headers.get('location')).toContain('linkedin=expired');
  expect(fetcher).not.toHaveBeenCalled();
  await callback(request);
  fetcher.mockClear();
  expect((await callback(request)).headers.get('location')).toContain('linkedin=expired');
  expect(fetcher).not.toHaveBeenCalled();
});

it('keeps the existing connection when consent is denied or LinkedIn fails', async () => {
  linkedinAnswers();
  await turn(true);
  await callback((await begin()).request);
  const before = rows();

  const denied = await begin({ error: 'user_cancelled_authorize' });
  expect((await callback(denied.request)).headers.get('location')).toContain('linkedin=denied');
  vi.stubGlobal('fetch', async () => new Response('private detail', { status: 500 }));
  const failed = await callback((await begin()).request);
  expect(failed.headers.get('location')).toContain('linkedin=failed');
  expect(rows()).toEqual(before);
});

it('stores nothing if the integration is turned off while LinkedIn is answering', async () => {
  await turn(true);
  const { request } = await begin();
  vi.stubGlobal('fetch', async (url: string) => {
    state.store!.sqlite.exec('UPDATE linkedin_settings SET enabled = 0');
    return url.includes('userinfo')
      ? Response.json({ sub: 'member-123', name: 'Example Author' })
      : Response.json({ access_token: accessToken, expires_in: 3600 });
  });
  expect((await callback(request)).headers.get('location')).toContain('linkedin=expired');
  expect(rows()).toEqual([]);
});

it('lets the other admin reconnect but not disconnect', async () => {
  linkedinAnswers();
  await turn(true);
  await callback((await begin()).request);
  state.admin = two;
  expect((await disconnect(post('disconnect'))).status).toBe(403);
  expect(rows()).toHaveLength(1);

  linkedinAnswers('Second Author');
  await callback((await begin()).request);
  expect((await readLinkedInStatus()).connection).toMatchObject({
    memberName: 'Second Author',
    connectedBy: 'admin-2',
  });
  const response = await disconnect(post('disconnect'));
  expect((await response.json()).linkedin.connection).toBeNull();
  expect(rows()).toEqual([]);
});

it('keeps the connection while off and works with a sign-in pending', async () => {
  linkedinAnswers();
  await turn(true);
  await callback((await begin()).request);
  await begin();
  expect((await turn(false)).status).toBe(200);
  expect(rows()).toHaveLength(1);
});

it.each([
  ['LINKEDIN_CLIENT_ID', ''],
  ['LINKEDIN_CLIENT_SECRET', ''],
  ['LINKEDIN_TOKEN_KEY', 'too-short'],
  ['ADMIN_ORIGIN', 'http://portfolio.example'],
])('reports the server as not set up when %s is unusable', async (name, value) => {
  await turn(true);
  vi.stubEnv(name, value);
  expect((await readLinkedInStatus()).configured).toBe(false);
  expect((await start(post('start'))).status).toBe(409);
});
