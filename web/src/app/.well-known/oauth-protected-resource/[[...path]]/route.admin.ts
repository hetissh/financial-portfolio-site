// Tells an agent which sign-in server protects /mcp/ (RFC 9728).
import { resourceMetadata } from '@/lib/mcp/grants';
import { jsonReply, serverOrigin } from '@/lib/mcp/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const path = (await params).path?.join('/') ?? '';
  if (path && path !== 'mcp') return jsonReply({ message: 'Not found' }, { status: 404 });
  const origin = serverOrigin(request);
  return origin instanceof Response ? origin : jsonReply(resourceMetadata(origin));
}
