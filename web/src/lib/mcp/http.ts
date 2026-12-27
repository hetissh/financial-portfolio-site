// Shared request checks and replies for the public MCP and OAuth routes.
import { adminEnabled, allowedAdminOrigin } from '@/lib/admin/auth';
import { boundedText } from '@/lib/admin/guard';
import { OAuthError } from './grants';

const noStore = { 'Cache-Control': 'no-store' };
export const jsonReply = (body: unknown, init: ResponseInit = {}) =>
  Response.json(body, { ...init, headers: { ...noStore, ...init.headers } });

/** This server's own address, or a refusal when the admin is off or the host is not its own. */
export function serverOrigin(request: Request): string | Response {
  if (!adminEnabled()) return jsonReply({ message: 'Not found' }, { status: 404 });
  return (
    allowedAdminOrigin(request.headers.get('host')) ??
    jsonReply({ message: 'Invalid admin host.' }, { status: 403 })
  );
}

/** Reads a small OAuth body and turns refusals into the standard OAuth error reply. */
export async function oauthReply(
  request: Request,
  contentType: string,
  answer: (body: string, origin: string) => Promise<Response>,
) {
  const origin = serverOrigin(request);
  if (origin instanceof Response) return origin;
  try {
    if (!request.headers.get('content-type')?.startsWith(contentType))
      throw new OAuthError('invalid_request', `Send ${contentType}.`);
    return await answer(await boundedText(request, 16 * 1024), origin);
  } catch (error) {
    if (error instanceof OAuthError)
      return jsonReply({ error: error.code, error_description: error.message }, { status: 400 });
    if (error instanceof SyntaxError || error instanceof RangeError)
      return jsonReply({ error: 'invalid_request' }, { status: 400 });
    console.error('Agent sign-in failed:', error);
    return jsonReply({ error: 'server_error' }, { status: 500 });
  }
}
