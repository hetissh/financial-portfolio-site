// Starts LinkedIn sign-in: issues one-time state and returns the address to send the admin to.
import { linkedinConfig } from '@/lib/linkedin/config';
import { linkedinAuthorizationUrl } from '@/lib/linkedin/oauth';
import { issueLinkedInState, linkedinStateLifetimeSeconds } from '@/lib/linkedin/oauth-state';
import {
  browserProofCookie,
  linkedinAdmin,
  linkedinFailure,
  linkedinMessage,
  noStore,
} from '@/lib/linkedin/request';

export async function POST(request: Request) {
  try {
    const admin = await linkedinAdmin(request);
    if (admin instanceof Response) return admin;
    const config = linkedinConfig();
    if (!config) return linkedinMessage('LinkedIn is not set up on the server yet.', 409);
    const issued = await issueLinkedInState(admin);
    // The switch can be turned off between the check above and this write.
    if (!issued) return linkedinMessage('Not found.', 404);
    return Response.json(
      { url: linkedinAuthorizationUrl(config, issued.state).toString() },
      {
        headers: {
          ...noStore,
          'Set-Cookie': browserProofCookie(issued.browserProof, linkedinStateLifetimeSeconds),
        },
      },
    );
  } catch (error) {
    return linkedinFailure(error, 'Could not start LinkedIn sign-in.');
  }
}
