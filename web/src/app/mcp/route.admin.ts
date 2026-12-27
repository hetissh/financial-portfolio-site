// The MCP endpoint: answers one JSON-RPC request at a time for an agent an admin has approved.
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { agentFromRequest } from '@/lib/mcp/grants';
import { jsonReply, serverOrigin } from '@/lib/mcp/http';
import { portfolioServer } from '@/lib/mcp/tools';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const origin = serverOrigin(request);
  if (origin instanceof Response) return origin;
  // Browsers send Origin; another site's page must not reach this even with a token.
  const from = request.headers.get('origin');
  if (from && from !== origin)
    return jsonReply({ message: 'Cross-origin request blocked.' }, { status: 403 });
  const agent = await agentFromRequest(request);
  if (!agent)
    return jsonReply(
      { error: 'invalid_token', error_description: 'Connect this agent to continue.' },
      {
        status: 401,
        headers: {
          'WWW-Authenticate': `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp", scope="portfolio"${
            request.headers.has('authorization') ? ', error="invalid_token"' : ''
          }`,
        },
      },
    );
  // Nothing is kept between requests, so any Worker instance can answer the next one.
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: 1024 * 1024,
  });
  await portfolioServer(agent.admin, agent.grant.clientName).connect(transport);
  return transport.handleRequest(request);
}

/** There are no server-sent streams or sessions, which clients accept as 405. */
const notAllowed = () => new Response(null, { status: 405, headers: { Allow: 'POST' } });
export const GET = notAllowed;
export const DELETE = notAllowed;
