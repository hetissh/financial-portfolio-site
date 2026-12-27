// The OAuth authorization endpoint. It keeps the request, then opens the approval page, where
// Cloudflare Access or the local sign-in decides who may approve it.
import { readConnectRequest } from '@/lib/mcp/grants';
import { serverOrigin } from '@/lib/mcp/http';
import { fitsWaitingCookie, waitingCookie } from '@/lib/mcp/waiting';

const plain = (message: string) =>
  new Response(message, { status: 400, headers: { 'Cache-Control': 'no-store' } });

export async function GET(request: Request) {
  const origin = serverOrigin(request);
  if (origin instanceof Response) return origin;
  const query = new URL(request.url).searchParams;
  if (!fitsWaitingCookie(query.toString())) return plain('This request is too long.');
  const result = await readConnectRequest(query, origin);
  // An unknown agent or address is never redirected to.
  if (!('client' in result) && !result.redirect) return plain(result.message);
  const location = 'client' in result ? `${origin}/admin/connect/` : result.redirect!;
  return new Response(null, {
    status: 303,
    headers: {
      Location: location,
      'Cache-Control': 'no-store',
      ...('client' in result && { 'Set-Cookie': waitingCookie(query.toString(), origin) }),
    },
  });
}
