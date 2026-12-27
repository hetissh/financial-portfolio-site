// Tells an agent where to register, ask for approval and get tokens (RFC 8414).
import { serverMetadata } from '@/lib/mcp/grants';
import { jsonReply, serverOrigin } from '@/lib/mcp/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const path = (await params).path?.join('/') ?? '';
  if (path && path !== 'mcp') return jsonReply({ message: 'Not found' }, { status: 404 });
  const origin = serverOrigin(request);
  return origin instanceof Response ? origin : jsonReply(serverMetadata(origin));
}
