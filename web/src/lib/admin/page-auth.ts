// Guards admin Server Component pages for both local password mode and cloud Clerk mode.
// Delegates local mode to `lib/admin/auth.ts` unchanged and handles Clerk redirects/refresh in cloud mode.
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { allowedAdminOrigin, cloudAdminEnabled, requireAdminPage } from './auth';
import type { PublicAdmin } from './auth-store';
import { resolveCloudAdmin } from '@/lib/cloud/admins';
import { safeAdminReturnPath } from '@/lib/cloud/clerk';
import { waitingRequest } from '@/lib/mcp/waiting';

/**
 * Ensures an active admin is signed in before rendering an admin page or layout.
 * In cloud mode, expired sessions with an active Clerk client redirect through the handshake
 * refresh route while signed-out, unauthorized, or disabled visitors go to `/login/` with a safe
 * same-origin return path.
 */
export async function requireAdminPageAccess(returnTo?: string): Promise<PublicAdmin> {
  if (!cloudAdminEnabled()) return requireAdminPage();

  const requestHeaders = await headers();
  if (!allowedAdminOrigin(requestHeaders.get('host'))) notFound();

  const result = await resolveCloudAdmin(requestHeaders);
  if (result.status === 'active') return result.admin;

  const fallbackTarget = (await waitingRequest()) ? '/admin/connect/' : '/admin/';
  const target = safeAdminReturnPath(returnTo ?? fallbackTarget);

  if (result.status === 'needs-refresh') {
    redirect(`/api/admin-auth/clerk-handshake/?next=${encodeURIComponent(target)}`);
  }
  if (result.status === 'disabled') {
    redirect('/login/?status=disabled');
  }
  if (result.status === 'unauthorized') {
    redirect('/login/?status=unauthorized');
  }
  if (result.status === 'misconfigured') {
    redirect('/login/?status=unavailable');
  }
  redirect(`/login/?next=${encodeURIComponent(target)}`);
}
