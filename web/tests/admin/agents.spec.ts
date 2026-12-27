// Connects a real MCP client through discovery, sign-in and approval, then edits a note with it.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import accounts from '../fixtures/admin-accounts.json' with { type: 'json' };

const site = 'http://127.0.0.1:4186';

/** The part an agent plays: it keeps its tokens and listens for the browser to come back. */
async function agent(name: string, address = `${site}/mcp/`) {
  const answers: URL[] = [];
  const listener = createServer((request, response) => {
    const url = new URL(request.url!, 'http://127.0.0.1');
    // Firefox also asks for a favicon here.
    if (url.pathname === '/callback') answers.push(url);
    response.end('Return to your agent.');
  });
  await new Promise<void>((resolve) => listener.listen(0, '127.0.0.1', resolve));
  const redirectUrl = `http://127.0.0.1:${(listener.address() as AddressInfo).port}/callback`;
  // The SDK hands these values back unchanged, so their own types are not needed here.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const saved: Record<string, any> = {};
  const transport = () =>
    new StreamableHTTPClientTransport(new URL(address), {
      authProvider: {
        redirectUrl,
        clientMetadata: { client_name: name, redirect_uris: [redirectUrl] },
        state: () => 'state-value',
        clientInformation: () => saved.client,
        saveClientInformation: (value) => void (saved.client = value),
        tokens: () => saved.tokens,
        saveTokens: (value) => void (saved.tokens = value),
        redirectToAuthorization: (url) => void (saved.url = url.href),
        saveCodeVerifier: (value) => void (saved.verifier = value),
        codeVerifier: () => saved.verifier,
      },
    });
  const first = transport();
  await expect(new Client({ name, version: '1' }).connect(first)).rejects.toThrow(
    UnauthorizedError,
  );
  return {
    approvalUrl: saved.url as string,
    answers,
    tokens: () => saved.tokens as { access_token: string },
    async connect() {
      await first.finishAuth(answers.at(-1)!.searchParams.get('code')!);
      const client = new Client({ name, version: '1' });
      await client.connect(transport());
      return client;
    },
    close: () => new Promise((resolve) => listener.close(resolve)),
  };
}
const json = (result: Awaited<ReturnType<Client['callTool']>>) =>
  JSON.parse((result.content as { text: string }[])[0].text);

test('an admin approves an agent, it edits a note, and disconnecting ends its access', async ({
  page,
}) => {
  const app = await agent('Browser test agent');
  await page.goto(app.approvalUrl);
  await expect(page).toHaveURL(`${site}/admin/connect/`);
  await expect(page.getByRole('heading', { name: /Allow “Browser test agent”/ })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include('main').analyze();
  expect(violations).toEqual([]);
  await page.getByRole('button', { name: 'Allow', exact: true }).click();
  await expect(page.getByText('Return to your agent.')).toBeVisible();
  expect(app.answers[0].searchParams.get('state')).toBe('state-value');
  expect(app.answers[0].searchParams.get('iss')).toBe(site);

  const client = await app.connect();
  const created = json(
    await client.callTool({
      name: 'create_note',
      arguments: {
        title: 'Written by an agent',
        summary: 'A note from the MCP test.',
        category: 'Valuation',
        sections: [{ heading: 'Start', markdown: 'It has **bold** text.' }],
      },
    }),
  );
  await page.goto(created.editPath);
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Written by an agent');
  await client.callTool({
    name: 'trash_note',
    arguments: { id: created.id, version: created.version },
  });

  await page.goto('/admin/admins/');
  const card = page.getByRole('region', { name: 'Agents' });
  await expect(card.getByText(`${site}/mcp/`)).toBeVisible();
  page.on('dialog', (dialog) => void dialog.accept());
  await card.getByRole('button', { name: 'Disconnect Browser test agent' }).click();
  await expect(card.getByText('Browser test agent disconnected.')).toBeVisible();
  const refused = await page.request.post('/mcp/', {
    headers: { Authorization: `Bearer ${app.tokens().access_token}` },
    data: {},
  });
  expect(refused.status()).toBe(401);
  await app.close();
});

test('a refused agent gets no code', async ({ page }) => {
  // Without the trailing slash, as people often type it.
  const app = await agent('Refused agent', `${site}/mcp`);
  const framed = await page.request.post('/admin/api/agents/decision/', {
    headers: { Origin: site, 'Sec-Fetch-Dest': 'iframe' },
    form: { request: new URL(app.approvalUrl).search.slice(1), decision: 'allow' },
    maxRedirects: 0,
  });
  expect(framed.status()).toBe(403);
  await page.goto(app.approvalUrl);
  await page.getByRole('button', { name: 'Don’t allow' }).click();
  await expect(page.getByText('Return to your agent.')).toBeVisible();
  expect(app.answers[0].searchParams.get('error')).toBe('access_denied');
  expect(app.answers[0].searchParams.has('code')).toBe(false);
  await app.close();
});

test('approval needs a signed-in admin and survives signing in', async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'One sign-in is enough; attempts are limited.');
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  const app = await agent('Signed-out agent');
  const decision = await page.request.post(`${site}/admin/api/agents/decision/`, {
    headers: { Origin: site },
    form: { request: new URL(app.approvalUrl).search.slice(1), decision: 'allow' },
    maxRedirects: 0,
  });
  expect(decision.status()).toBe(401);
  await page.goto(app.approvalUrl);
  await expect(page).toHaveURL(`${site}/login/`);
  await page.locator('input[name="email"]').fill(accounts.accounts[1].email);
  await page.locator('input[name="password"]').fill(accounts.accounts[1].password);
  await page.locator('input[name="password"]').press('Enter');
  await page.getByRole('link', { name: 'Review request' }).click();
  await page.getByRole('button', { name: 'Allow', exact: true }).click();
  await expect(page.getByText('Return to your agent.')).toBeVisible();
  await (await app.connect()).close();
  await app.close();
  await context.close();
});

test('the server describes itself and refuses other origins', async ({ request }) => {
  const resource = await request.get('/.well-known/oauth-protected-resource/mcp');
  expect(await resource.json()).toMatchObject({
    resource: `${site}/mcp`,
    authorization_servers: [site],
  });
  expect((await request.get('/.well-known/oauth-protected-resource/other')).status()).toBe(404);
  const metadata = await (await request.get('/.well-known/oauth-authorization-server')).json();
  expect(metadata).toMatchObject({ issuer: site, code_challenge_methods_supported: ['S256'] });
  const foreign = await request.post('/mcp/', { headers: { Origin: 'https://evil.example' } });
  expect(foreign.status()).toBe(403);
  const anonymous = await request.post('/mcp/', { data: {} });
  expect(anonymous.status()).toBe(401);
  expect(anonymous.headers()['www-authenticate']).toContain(
    `${site}/.well-known/oauth-protected-resource/mcp`,
  );
  expect((await request.get('/mcp/')).status()).toBe(405);
});
