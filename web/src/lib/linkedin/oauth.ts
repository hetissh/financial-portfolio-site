// Implements LinkedIn's authorization-code exchange and member lookup for server-side use.
import { z } from 'zod';

const authorizeEndpoint = 'https://www.linkedin.com/oauth/v2/authorization';
const tokenEndpoint = 'https://www.linkedin.com/oauth/v2/accessToken';
const memberEndpoint = 'https://api.linkedin.com/v2/userinfo';
const scopes = ['openid', 'profile', 'w_member_social'] as const;

const grantSchema = z.object({
  access_token: z
    .string()
    .min(1)
    .max(8192)
    .regex(/^[A-Za-z0-9._~+/-]+=*$/),
  expires_in: z
    .number()
    .int()
    .positive()
    .max(366 * 24 * 60 * 60),
  scope: z.string().min(1).max(1024).optional(),
});
const memberSchema = z.object({
  sub: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  name: z.string().trim().min(1).max(200),
});

type LinkedInClient = {
  clientId: string;
  redirectUri: string;
};

export function linkedinAuthorizationUrl({ clientId, redirectUri }: LinkedInClient, state: string) {
  const url = new URL(authorizeEndpoint);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
    scope: scopes.join(' '),
  }).toString();
  return url;
}

async function linkedinJson(
  endpoint: string,
  init: RequestInit,
  message: string,
): Promise<unknown> {
  try {
    const response = await fetch(endpoint, {
      ...init,
      cache: 'no-store',
      // Never forward an authorization code or token to a redirected destination: a 3xx is not
      // `ok`, so it fails below. 'error' would reject every request on this Worker, because
      // Cloudflare supports it only from compatibility date 2026-12-22.
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return await response.json();
  } catch {
    // Provider errors can contain request details. Return only the local message below.
  }
  throw new Error(message);
}

/** Call after consuming the admin's one-time OAuth state. The returned token stays server-side. */
export async function exchangeLinkedInCode(
  { clientId, clientSecret, redirectUri }: LinkedInClient & { clientSecret: string },
  code: string,
  now = Date.now(),
) {
  const grant = grantSchema.safeParse(
    await linkedinJson(
      tokenEndpoint,
      {
        method: 'POST',
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
        }),
      },
      'LinkedIn could not complete authorization.',
    ),
  );
  if (!grant.success) throw new Error('LinkedIn returned an invalid authorization response.');

  // OAuth omits scope when the grant matches the request. LinkedIn may URL-encode the field,
  // and may separate scopes with commas instead of spaces.
  const scope = grant.data.scope;
  const granted = scope
    ? new URLSearchParams(`scope=${scope}`).get('scope')!.split(/[\s,]+/)
    : scopes;
  if (!scopes.every((permission) => granted.includes(permission)))
    throw new Error('LinkedIn did not grant the required posting permissions.');

  const member = memberSchema.safeParse(
    await linkedinJson(
      memberEndpoint,
      { headers: { Authorization: `Bearer ${grant.data.access_token}` } },
      'LinkedIn could not look up the connected member.',
    ),
  );
  if (!member.success) throw new Error('LinkedIn returned an invalid member profile.');

  return {
    memberUrn: `urn:li:person:${member.data.sub}`,
    memberName: member.data.name,
    accessToken: grant.data.access_token,
    expiresAt: new Date(now + grant.data.expires_in * 1000).toISOString(),
  };
}
