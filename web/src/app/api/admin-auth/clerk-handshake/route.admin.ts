// Initiates or completes Clerk's browser handshake to refresh short-lived session tokens.
import { allowedAdminOrigin, cloudAdminEnabled } from '@/lib/admin/auth';
import { handleClerkHandshake } from '@/lib/cloud/clerk';

export async function GET(request: Request) {
  if (!cloudAdminEnabled()) return new Response(null, { status: 404 });
  const origin = allowedAdminOrigin(request.headers.get('host'));
  if (!origin) return new Response(null, { status: 404 });
  return handleClerkHandshake(request, origin);
}
