// Ends the current session and clears its browser cookie.
import {
  allowedAdminOrigin,
  cloudAdminEnabled,
  sameOrigin,
  sessionToken,
  SESSION_COOKIE,
} from '@/lib/admin/auth';
import { logOut } from '@/lib/admin/auth-store';
import { clearClerkCookieHeaders, revokeClerkSession } from '@/lib/cloud/clerk';
import { runtimeSetting } from '@/lib/runtime-env';

export async function POST(request: Request) {
  const origin = allowedAdminOrigin(request.headers.get('host'));
  if (!origin) return new Response(null, { status: 404 });
  if (!sameOrigin(request)) return new Response('Cross-origin request blocked.', { status: 403 });
  if (cloudAdminEnabled()) {
    await revokeClerkSession(request);
    const headers = new Headers({
      Location: new URL('/', origin).toString(),
      'Cache-Control': 'no-store',
    });
    for (const cookie of await clearClerkCookieHeaders(request, origin)) {
      headers.append('Set-Cookie', cookie);
    }
    return new Response(null, { status: 303, headers });
  }
  logOut(sessionToken(request));
  // Response.redirect has immutable headers; use the validated Host because Next may rewrite request.url.
  return new Response(null, {
    status: 303,
    headers: {
      Location: new URL('/', origin).toString(),
      'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${runtimeSetting('ADMIN_ORIGIN')?.startsWith('https://') ? '; Secure' : ''}`,
    },
  });
}
