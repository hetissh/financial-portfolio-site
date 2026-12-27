// Verifies agent sign-in rules against both stores: the local file and the real D1 migration.
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import accounts from '../fixtures/admin-accounts.json';
import { createD1 } from './d1-fake';

const state = vi.hoisted(() => ({ d1: undefined as ReturnType<typeof createD1> | undefined }));
vi.mock('../../src/lib/cloud/bindings', () => ({ database: () => state.d1!.db }));

const { initializeAdmins, publicAdmins, updateAdmin } =
  await import('../../src/lib/admin/auth-store');
const { cloudPublicAdmins, cloudUpdateAdmin } = await import('../../src/lib/cloud/admins');
const grants = await import('../../src/lib/mcp/grants');
const { MAX_IDLE_CLIENTS } = await import('../../src/lib/mcp/records');

const origin = 'https://admin.example.com';
const redirect = 'http://127.0.0.1:4100/callback';
const verifier = 'v'.repeat(43);
const challenge = createHash('sha256').update(verifier).digest('base64url');
let folder: string;

const query = (clientId: string, changes: Record<string, string> = {}) =>
  new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirect,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state: 'abc',
    ...changes,
  });
const bearer = (token: string) =>
  new Request(`${origin}/mcp/`, { headers: { authorization: `Bearer ${token}` } });

describe.each(['local', 'cloudflare'] as const)('agent sign-in with the %s store', (source) => {
  const admins = async () => (source === 'local' ? publicAdmins() : cloudPublicAdmins());

  beforeEach(async () => {
    folder = mkdtempSync(path.join(tmpdir(), 'portfolio-agents-'));
    vi.stubEnv('PORTFOLIO_AUTH_FILE', path.join(folder, 'accounts.json'));
    vi.stubEnv('PORTFOLIO_DATA_SOURCE', source === 'local' ? 'local' : 'cloudflare');
    if (source === 'local') initializeAdmins([accounts.accounts[0], accounts.accounts[1]]);
    else {
      state.d1 = createD1();
      state.d1.sqlite.exec(readFileSync('cloudflare/migrations/0005_mcp_agents.sql', 'utf8'));
      const slot = state.d1.sqlite.prepare(
        "UPDATE portfolio_admins SET email = ?, status = 'active' WHERE id = ?",
      );
      slot.run('one@example.com', 'admin-1');
      slot.run('two@example.com', 'admin-2');
    }
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  const register = () =>
    grants.registerClient({ client_name: 'Test\n agent', redirect_uris: [redirect] });
  async function approve() {
    const client = await register();
    const request = await grants.readConnectRequest(query(client.id), origin);
    if (!('client' in request)) throw new Error(request.message);
    return { client, code: await grants.issueCode(request, (await admins())[0]) };
  }
  const exchange = (clientId: string, code: string, changes: Record<string, string> = {}) =>
    grants.issueTokens(
      new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        redirect_uri: redirect,
        code,
        code_verifier: verifier,
        ...changes,
      }),
      origin,
    );
  const refresh = (clientId: string, token: string) =>
    grants.issueTokens(
      new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: clientId,
        refresh_token: token,
      }),
      origin,
    );
  async function connect() {
    const { client, code } = await approve();
    return { client, tokens: await exchange(client.id, code) };
  }

  it('gives an approved agent access as the admin who approved it', async () => {
    const { client, tokens } = await connect();
    expect(client.name).toBe('Test agent');
    const agent = await grants.agentFromRequest(bearer(tokens.access_token));
    expect(agent?.admin.id).toBe('admin-1');
    expect((await grants.agentStore().grants(Date.now()))[0].lastUsedAt).toBeGreaterThan(0);
    expect(await grants.agentFromRequest(bearer('x'.repeat(43)))).toBeUndefined();
  });

  it('accepts a code once, only with its own verifier, client and address', async () => {
    const { client, code } = await approve();
    await exchange(client.id, code);
    await expect(exchange(client.id, code)).rejects.toMatchObject({ code: 'invalid_grant' });
    const other = await register();
    for (const [id, changes] of [
      ['', { code_verifier: 'w'.repeat(43) }],
      ['', { redirect_uri: 'http://127.0.0.1:4100/other' }],
      [other.id, {}],
    ] as const) {
      const next = await approve();
      await expect(exchange(id || next.client.id, next.code, changes)).rejects.toMatchObject({
        code: 'invalid_grant',
      });
    }
    await expect(
      exchange(client.id, code, { resource: 'https://other.example.com/mcp' }),
    ).rejects.toMatchObject({ code: 'invalid_target' });
  });

  it('expires codes and access tokens', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { client, code } = await approve();
    vi.setSystemTime(Date.now() + 3 * 60_000);
    await expect(exchange(client.id, code)).rejects.toMatchObject({ code: 'invalid_grant' });
    const { tokens } = await connect();
    vi.setSystemTime(Date.now() + 61 * 60_000);
    expect(await grants.agentFromRequest(bearer(tokens.access_token))).toBeUndefined();
  });

  it('rotates refresh tokens and ends the connection when an old one is reused', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { client, tokens } = await connect();
    const next = await refresh(client.id, tokens.refresh_token);
    expect(await grants.agentFromRequest(bearer(tokens.access_token))).toBeUndefined();
    // Two sessions refreshing together: the late one fails, but the connection survives.
    await expect(refresh(client.id, tokens.refresh_token)).rejects.toMatchObject({
      code: 'invalid_grant',
    });
    expect(await grants.agentFromRequest(bearer(next.access_token))).toBeDefined();
    vi.setSystemTime(Date.now() + 2 * 60_000);
    await expect(refresh(client.id, tokens.refresh_token)).rejects.toThrow();
    expect(await grants.agentFromRequest(bearer(next.access_token))).toBeUndefined();
  });

  it('stops working when the admin is disabled or the agent is disconnected', async () => {
    const { client, tokens } = await connect();
    const [admin] = await grants.agentStore().grants(Date.now());
    expect(await grants.agentStore().removeGrant(admin.id)).toBe(true);
    expect(await grants.agentFromRequest(bearer(tokens.access_token))).toBeUndefined();

    const second = await connect();
    const slot = (await admins())[0];
    const change = { name: slot.name, status: 'disabled' as const, updatedAt: slot.updatedAt };
    if (source === 'local') updateAdmin('admin-2', 'admin-1', change);
    else await cloudUpdateAdmin('admin-2', 'admin-1', change);
    expect(await grants.agentFromRequest(bearer(second.tokens.access_token))).toBeUndefined();
    await expect(refresh(client.id, second.tokens.refresh_token)).rejects.toThrow();
  });

  it('only returns to registered addresses, and requires PKCE', async () => {
    const { id } = await register();
    const read = (changes: Record<string, string>) =>
      grants.readConnectRequest(query(id, changes), origin);
    // A local app's port changes between runs; nothing else may.
    expect(await read({ redirect_uri: 'http://127.0.0.1:9999/callback' })).toHaveProperty('client');
    for (const address of ['https://evil.example/callback', 'http://127.0.0.1:4100/x', 'nope'])
      expect(await read({ redirect_uri: address })).not.toHaveProperty('redirect');
    expect(await grants.readConnectRequest(query('unknown'), origin)).not.toHaveProperty(
      'redirect',
    );
    for (const changes of [
      { code_challenge_method: 'plain' },
      { code_challenge: '' },
      { response_type: 'token' },
      { resource: 'https://other.example.com/mcp' },
    ] as Record<string, string>[])
      expect(await read(changes)).toMatchObject({
        redirect: expect.stringMatching(/^http:\/\/127\.0\.0\.1:4100\/callback\?error=.*state=abc/),
      });
    expect(await read({ resource: `${origin}/mcp/` })).toHaveProperty('client');
  });

  it('refuses unsafe return addresses at registration', async () => {
    for (const uri of [
      'javascript:alert(1)',
      'data:text/html,x',
      'http://example.com/callback',
      'https://user:pass@example.com/',
      'https://example.com/#part',
    ])
      await expect(grants.registerClient({ redirect_uris: [uri] })).rejects.toMatchObject({
        code: 'invalid_redirect_uri',
      });
    await grants.registerClient({ redirect_uris: ['cursor://anysphere.cursor-mcp/callback'] });
  });

  it('drops the oldest idle registrations but keeps connected agents', async () => {
    const { client } = await connect();
    const idle = await register();
    for (let count = 0; count < MAX_IDLE_CLIENTS; count++)
      await grants.agentStore().addClient({
        id: `later-${count}`,
        name: 'Later',
        redirectUris: [redirect],
        createdAt: Date.now() + 1 + count,
      });
    expect(await grants.agentStore().client(client.id)).toBeDefined();
    expect(await grants.agentStore().client(idle.id)).toBeUndefined();
    expect(await grants.agentStore().client('later-0')).toBeDefined();
  });

  it('stores only hashes', async () => {
    const { tokens } = await connect();
    const file = path.join(folder, 'agents.json');
    const saved =
      source === 'local'
        ? readFileSync(file, 'utf8')
        : JSON.stringify(state.d1!.sqlite.prepare('SELECT * FROM mcp_grants').all());
    expect(saved).not.toContain(tokens.access_token);
    expect(saved).not.toContain(tokens.refresh_token);
    if (source === 'local') expect(statSync(file).mode & 0o077).toBe(0);
  });
});
