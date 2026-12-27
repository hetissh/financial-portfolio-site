// Exchanges an approval code or refresh token for new tokens.
import { issueTokens } from '@/lib/mcp/grants';
import { jsonReply, oauthReply } from '@/lib/mcp/http';

export const POST = (request: Request) =>
  oauthReply(request, 'application/x-www-form-urlencoded', async (body, origin) =>
    jsonReply(await issueTokens(new URLSearchParams(body), origin)),
  );
