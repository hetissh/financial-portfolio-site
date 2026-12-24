// Finishes LinkedIn sign-in and returns the admin to Admin management with the outcome.
import { linkedinConfig } from '@/lib/linkedin/config';
import { saveLinkedInConnection } from '@/lib/linkedin/connection';
import { exchangeLinkedInCode } from '@/lib/linkedin/oauth';
import { consumeLinkedInState } from '@/lib/linkedin/oauth-state';
import { browserProof, browserProofCookie, linkedinAdmin, noStore } from '@/lib/linkedin/request';
import type { LinkedInOutcome } from '@/lib/linkedin/status';

function finish(outcome: LinkedInOutcome) {
  return new Response(null, {
    status: 303,
    headers: {
      ...noStore,
      Location: `/admin/admins/?linkedin=${outcome}`,
      'Set-Cookie': browserProofCookie('', 0),
    },
  });
}

export async function GET(request: Request) {
  try {
    const admin = await linkedinAdmin(request);
    if (admin instanceof Response) return admin;
    const query = new URL(request.url).searchParams;
    // Check the state before anything else in the query, so a forged link cannot do more than fail.
    if (!(await consumeLinkedInState(admin, query.get('state') ?? '', browserProof(request))))
      return finish('expired');
    if (query.get('error')?.startsWith('user_cancelled')) return finish('denied');
    const code = query.get('code');
    const config = linkedinConfig();
    if (!code || !config) {
      console.error('LinkedIn returned no authorization code, or its settings are missing.');
      return finish('failed');
    }
    const member = await exchangeLinkedInCode(config, code);
    const saved = await saveLinkedInConnection(admin.id, config.tokenKey, member);
    return finish(saved ? 'connected' : 'expired');
  } catch (error) {
    // Errors from the exchange carry only local wording, never the code or the token.
    console.error('LinkedIn sign-in failed:', error);
    return finish('failed');
  }
}
