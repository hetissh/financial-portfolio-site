// Shared access rules and responses for the LinkedIn admin routes.
import {
  adminFromRequestAsync,
  cloudAdminEnabled,
  requireAdminRequestAsync,
  sameOrigin,
} from '@/lib/admin/auth';
import type { PublicAdmin } from '@/lib/admin/auth-store';
import { linkedinCallbackPath } from './config';
import { linkedinEnabled, readLinkedInStatus } from './connection';

export const noStore = { 'Cache-Control': 'no-store' };

const proofCookie = 'linkedin_oauth_proof';

/**
 * Ties the callback to the browser that started sign-in (see oauth-state.ts). Lax, not Strict,
 * because the callback is a top-level navigation from linkedin.com. A zero lifetime clears it.
 */
export function browserProofCookie(value: string, maxAgeSeconds: number) {
  return `${proofCookie}=${value}; Path=${linkedinCallbackPath}; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=Lax`;
}

export function browserProof(request: Request) {
  for (const pair of (request.headers.get('cookie') ?? '').split(';')) {
    const [name, value] = pair.trim().split('=');
    if (name === proofCookie) return value ?? '';
  }
  return '';
}

export function linkedinMessage(message: string, status: number) {
  return Response.json({ message }, { status, headers: noStore });
}

/**
 * Returns the signed-in admin, or the response that refuses the request. The routes exist only in
 * the Cloudflare admin and, apart from the switch itself, only while the integration is on.
 */
export async function linkedinAdmin(
  request: Request,
  { whileOff = false }: { whileOff?: boolean } = {},
): Promise<PublicAdmin | Response> {
  if (!cloudAdminEnabled()) return linkedinMessage('Not found.', 404);
  const unauthorized = await requireAdminRequestAsync(request);
  if (unauthorized) return unauthorized;
  // The callback is a GET that arrives from linkedin.com; its one-time state replaces this check.
  if (request.method !== 'GET' && !sameOrigin(request))
    return linkedinMessage('Cross-origin request blocked.', 403);
  const admin = await adminFromRequestAsync(request);
  if (!admin) return linkedinMessage('Sign in again.', 401);
  if (!whileOff && !(await linkedinEnabled())) return linkedinMessage('Not found.', 404);
  return admin;
}

export async function linkedinStatusResponse() {
  return Response.json({ linkedin: await readLinkedInStatus() }, { headers: noStore });
}

/** Logs an unexpected failure on the server and tells the browser only that it failed. */
export function linkedinFailure(error: unknown, message: string) {
  console.error('LinkedIn admin request failed:', error);
  return linkedinMessage(message, 500);
}
