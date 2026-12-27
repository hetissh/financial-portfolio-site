// The OAuth 2.1 rules for connecting an agent: registration, approval, codes and tokens.
// Access always comes from an active admin's approval, and is checked again on every request.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { publicAdmins, tokenHash, type PublicAdmin } from '@/lib/admin/auth-store';
import { cloudAdminEnabled } from '@/lib/admin/auth';
import { cloudPublicAdmins } from '@/lib/cloud/admins';
import { d1AgentStore } from './d1-store';
import { fileAgentStore } from './file-store';
import type { AgentClient, AgentGrant } from './records';

export const AGENT_SCOPE = 'portfolio';
const CODE_MS = 2 * 60_000;
const ACCESS_MS = 60 * 60_000;
const REFRESH_MS = 30 * 24 * 60 * 60_000;
// Two sessions of one agent may refresh at the same moment; that is not treated as theft.
const REFRESH_RACE_MS = 60_000;
const USED_RESOLUTION_MS = 5 * 60_000;

export const agentStore = () => (cloudAdminEnabled() ? d1AgentStore : fileAgentStore);
const newToken = () => randomBytes(32).toString('base64url');

/** An OAuth error with its standard code, sent back to the agent as JSON or in the redirect. */
export class OAuthError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
const invalidGrant = () =>
  new OAuthError('invalid_grant', 'This sign-in has ended. Connect the agent again.');

/** The admin behind a code or grant, if still active and unchanged since the approval. */
async function approvingAdmin(entry: { adminId: string; adminVersion: number }) {
  const admins: PublicAdmin[] = cloudAdminEnabled() ? await cloudPublicAdmins() : publicAdmins();
  return admins.find(
    (admin) =>
      admin.id === entry.adminId &&
      admin.status === 'active' &&
      admin.authVersion === entry.adminVersion,
  );
}

const loopback = (url: URL) =>
  url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
// Desktop editors receive the code through their own address scheme.
const appSchemes = new Set(['cursor:', 'vscode:', 'vscode-insiders:', 'windsurf:', 'claude:']);

function parseUrl(value: string) {
  try {
    return new URL(value);
  } catch {
    return undefined;
  }
}

function safeRedirect(value: string) {
  const url = parseUrl(value);
  return Boolean(
    url &&
    !url.hash &&
    !url.username &&
    !url.password &&
    (url.protocol === 'https:' || loopback(url) || appSchemes.has(url.protocol)),
  );
}

const registrationSchema = z.object({
  client_name: z.string().optional(),
  redirect_uris: z.array(z.string().max(2000).refine(safeRedirect)).min(1).max(10),
});

/** Registers an app. This alone grants nothing. */
export async function registerClient(input: unknown): Promise<AgentClient> {
  const parsed = registrationSchema.safeParse(input);
  if (!parsed.success)
    throw new OAuthError(
      'invalid_redirect_uri',
      'Send redirect_uris that use HTTPS, a local address or a known editor.',
    );
  const name = parsed.data.client_name?.replace(/[\p{C}\s]+/gu, ' ').trim();
  const client = {
    id: randomUUID(),
    name: name?.slice(0, 80) || 'Unnamed agent',
    redirectUris: parsed.data.redirect_uris,
    createdAt: Date.now(),
  };
  await agentStore().addClient(client);
  return client;
}

/** Local apps listen on a different port each time, so only the port may differ (RFC 8252). */
function registeredRedirect(client: AgentClient, value: string) {
  if (client.redirectUris.includes(value)) return true;
  const url = parseUrl(value);
  if (!url || !loopback(url) || !safeRedirect(value)) return false;
  url.port = '';
  return client.redirectUris.some((entry) => {
    const saved = new URL(entry);
    if (!loopback(saved)) return false;
    saved.port = '';
    return saved.href === url.href;
  });
}

const resourceFor = (origin: string) => `${origin}/mcp`;
/** Refuses to issue tokens for another server's address (RFC 8707). */
function checkResource(resource: string | null, origin: string) {
  if (resource && resource.replace(/\/$/, '') !== resourceFor(origin))
    throw new OAuthError('invalid_target', 'This server only gives access to its own /mcp/.');
}

export type ConnectRequest = {
  client: AgentClient;
  redirectUri: string;
  state: string | null;
  challenge: string;
};
/** The approval cannot go ahead. `redirect` is set only once the return address is trusted. */
export type ConnectProblem = { message: string; redirect?: string };

export function returnAddress(
  request: Pick<ConnectRequest, 'redirectUri' | 'state'>,
  origin: string,
  result: Record<string, string>,
) {
  const url = new URL(request.redirectUri);
  for (const [name, value] of Object.entries(result)) url.searchParams.set(name, value);
  if (request.state !== null) url.searchParams.set('state', request.state);
  url.searchParams.set('iss', origin);
  return url.href;
}

/** Checks an agent's authorization request, both when it arrives and again when approved. */
export async function readConnectRequest(
  query: URLSearchParams,
  origin: string,
): Promise<ConnectRequest | ConnectProblem> {
  const client = await agentStore().client(query.get('client_id') ?? '');
  if (!client)
    return {
      message: 'This agent is not registered here. Remove it in the agent and add it again.',
    };
  const redirectUri =
    query.get('redirect_uri') ??
    (client.redirectUris.length === 1 ? client.redirectUris[0] : undefined);
  if (!redirectUri || !registeredRedirect(client, redirectUri))
    return { message: 'The agent asked to return to an address it did not register.' };
  const state = query.get('state');
  const refuse = (error: string, message: string): ConnectProblem => ({
    message,
    redirect: returnAddress({ redirectUri, state }, origin, { error, error_description: message }),
  });
  if (query.get('response_type') !== 'code')
    return refuse('unsupported_response_type', 'Only the code response type is supported.');
  const challenge = query.get('code_challenge') ?? '';
  if (query.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(challenge))
    return refuse('invalid_request', 'PKCE with S256 is required.');
  try {
    checkResource(query.get('resource'), origin);
  } catch (error) {
    if (error instanceof OAuthError) return refuse(error.code, error.message);
    throw error;
  }
  return { client, redirectUri, state, challenge };
}

/** Records the admin's approval and returns the code for the agent. */
export async function issueCode(request: ConnectRequest, admin: PublicAdmin) {
  const code = newToken();
  await agentStore().addCode({
    hash: tokenHash(code),
    clientId: request.client.id,
    adminId: admin.id,
    adminVersion: admin.authVersion,
    redirectUri: request.redirectUri,
    challenge: request.challenge,
    expiresAt: Date.now() + CODE_MS,
  });
  return code;
}

function newTokens(now: number) {
  const access = newToken();
  const refresh = newToken();
  return {
    stored: {
      accessHash: tokenHash(access),
      accessExpiresAt: now + ACCESS_MS,
      refreshHash: tokenHash(refresh),
      refreshExpiresAt: now + REFRESH_MS,
      rotatedAt: now,
    },
    response: {
      access_token: access,
      token_type: 'Bearer',
      expires_in: ACCESS_MS / 1000,
      refresh_token: refresh,
      scope: AGENT_SCOPE,
    },
  };
}

async function exchangeCode(form: URLSearchParams) {
  const now = Date.now();
  const code = await agentStore().takeCode(tokenHash(form.get('code') ?? ''));
  const verifier = form.get('code_verifier') ?? '';
  const redirectUri = form.get('redirect_uri');
  if (
    !code ||
    code.expiresAt <= now ||
    code.clientId !== form.get('client_id') ||
    (redirectUri !== null && redirectUri !== code.redirectUri) ||
    !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) ||
    createHash('sha256').update(verifier).digest('base64url') !== code.challenge
  )
    throw invalidGrant();
  const client = await agentStore().client(code.clientId);
  if (!client || !(await approvingAdmin(code))) throw invalidGrant();
  const tokens = newTokens(now);
  await agentStore().addGrant({
    id: randomUUID(),
    clientId: client.id,
    clientName: client.name,
    adminId: code.adminId,
    adminVersion: code.adminVersion,
    ...tokens.stored,
    previousRefreshHash: null,
    createdAt: now,
    lastUsedAt: null,
  });
  return tokens.response;
}

async function refreshGrant(form: URLSearchParams) {
  const now = Date.now();
  const store = agentStore();
  const presented = tokenHash(form.get('refresh_token') ?? '');
  const grant = await store.grantByRefresh(presented);
  if (!grant || grant.clientId !== form.get('client_id') || grant.refreshExpiresAt <= now)
    throw invalidGrant();
  // An already replaced token means two parties hold it, so the whole connection ends.
  const stolen = grant.refreshHash !== presented && now - grant.rotatedAt > REFRESH_RACE_MS;
  if (stolen || !(await approvingAdmin(grant))) {
    await store.removeGrant(grant.id);
    throw invalidGrant();
  }
  const tokens = newTokens(now);
  if (!(await store.rotateGrant(presented, tokens.stored))) throw invalidGrant();
  return tokens.response;
}

/** Answers the token endpoint for both grant types. */
export async function issueTokens(form: URLSearchParams, origin: string) {
  checkResource(form.get('resource'), origin);
  switch (form.get('grant_type')) {
    case 'authorization_code':
      return exchangeCode(form);
    case 'refresh_token':
      return refreshGrant(form);
    default:
      throw new OAuthError('unsupported_grant_type', 'Use authorization_code or refresh_token.');
  }
}

/** The grant and active admin behind a request's Bearer token, otherwise undefined. */
export async function agentFromRequest(
  request: Request,
): Promise<{ admin: PublicAdmin; grant: AgentGrant } | undefined> {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(
    request.headers.get('authorization') ?? '',
  )?.[1];
  if (!token) return;
  const now = Date.now();
  const grant = await agentStore().grantByAccess(tokenHash(token));
  if (!grant || grant.accessExpiresAt <= now) return;
  const admin = await approvingAdmin(grant);
  if (!admin) return;
  if (now - (grant.lastUsedAt ?? 0) > USED_RESOLUTION_MS)
    await agentStore().markUsed(grant.id, now);
  return { admin, grant };
}

/** Describes this server to agents (RFC 9728 and RFC 8414). */
export const resourceMetadata = (origin: string) => ({
  // Without the trailing slash, clients accept the server whether it was added with one or not.
  resource: resourceFor(origin),
  resource_name: 'Portfolio admin',
  authorization_servers: [origin],
  scopes_supported: [AGENT_SCOPE],
  bearer_methods_supported: ['header'],
});
export const serverMetadata = (origin: string) => ({
  issuer: origin,
  authorization_endpoint: `${origin}/admin/connect/start/`,
  token_endpoint: `${origin}/mcp/token/`,
  registration_endpoint: `${origin}/mcp/register/`,
  scopes_supported: [AGENT_SCOPE],
  response_types_supported: ['code'],
  response_modes_supported: ['query'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
  token_endpoint_auth_methods_supported: ['none'],
  code_challenge_methods_supported: ['S256'],
  authorization_response_iss_parameter_supported: true,
});
