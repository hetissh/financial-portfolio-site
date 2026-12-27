// Records an admin's choice on the approval page and returns them to the agent.
import { adminFromRequestAsync, requireAdminRequestAsync, sameOrigin } from '@/lib/admin/auth';
import { boundedText } from '@/lib/admin/guard';
import { issueCode, readConnectRequest, returnAddress } from '@/lib/mcp/grants';
import { jsonReply, serverOrigin } from '@/lib/mcp/http';
import { waitingCookie } from '@/lib/mcp/waiting';

export async function POST(request: Request) {
  const rejected = await requireAdminRequestAsync(request);
  if (rejected) return rejected;
  if (!sameOrigin(request))
    return jsonReply({ message: 'Cross-origin request blocked.' }, { status: 403 });
  // A page that frames the approval could trick an admin into pressing Allow.
  if ((request.headers.get('sec-fetch-dest') ?? 'document') !== 'document')
    return jsonReply({ message: 'Open the approval page in its own tab.' }, { status: 403 });
  const origin = serverOrigin(request);
  const admin = await adminFromRequestAsync(request);
  if (origin instanceof Response) return origin;
  if (!admin) return jsonReply({ message: 'Sign in to continue.' }, { status: 401 });

  let form: URLSearchParams;
  try {
    form = new URLSearchParams(await boundedText(request, 16 * 1024));
  } catch {
    return jsonReply({ message: 'Invalid request.' }, { status: 400 });
  }
  // The page posts back exactly the request it showed; it is checked again from the start.
  const result = await readConnectRequest(new URLSearchParams(form.get('request') ?? ''), origin);
  if (!('client' in result)) return jsonReply({ message: result.message }, { status: 400 });
  const answer: Record<string, string> =
    form.get('decision') === 'allow'
      ? { code: await issueCode(result, admin) }
      : { error: 'access_denied' };
  return new Response(null, {
    status: 303,
    headers: {
      Location: returnAddress(result, origin, answer),
      'Set-Cookie': waitingCookie('', origin),
      'Cache-Control': 'no-store',
    },
  });
}
