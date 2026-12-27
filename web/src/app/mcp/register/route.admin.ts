// Lets an agent register itself (RFC 7591). An admin must still approve it before it gets access.
import { registerClient } from '@/lib/mcp/grants';
import { jsonReply, oauthReply } from '@/lib/mcp/http';

export const POST = (request: Request) =>
  oauthReply(request, 'application/json', async (body) => {
    const client = await registerClient(JSON.parse(body));
    return jsonReply(
      {
        client_id: client.id,
        client_id_issued_at: Math.floor(client.createdAt / 1000),
        client_name: client.name,
        redirect_uris: client.redirectUris,
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      },
      { status: 201 },
    );
  });
