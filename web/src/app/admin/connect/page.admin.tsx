// Asks the signed-in admin whether an agent may edit the portfolio on their behalf.
import Link from 'next/link';
import { headers } from 'next/headers';
import { AdminMain, AdminSection } from '@/components/admin/AdminSection';
import { AdminPageHead, AdminPageIntro, AdminPageTitle } from '@/components/admin/AdminPageHead';
import { allowedAdminOrigin } from '@/lib/admin/auth';
import { requireAdminPageAccess } from '@/lib/admin/page-auth';
import { readConnectRequest } from '@/lib/mcp/grants';
import { waitingRequest } from '@/lib/mcp/waiting';
import styles from '@/components/admin/admin.module.css';

export const metadata = { title: 'Connect an agent' };

export default async function ConnectAgentPage() {
  const admin = await requireAdminPageAccess('/admin/connect/');
  const origin = allowedAdminOrigin((await headers()).get('host'))!;
  const query = await waitingRequest();
  const request = query && (await readConnectRequest(new URLSearchParams(query), origin));
  const ready = request && 'client' in request ? request : undefined;
  return (
    <AdminMain>
      <AdminPageHead>
        <AdminPageTitle>Connect an agent</AdminPageTitle>
        <AdminPageIntro>Signed in as {admin.name}.</AdminPageIntro>
      </AdminPageHead>
      <AdminSection className={styles.amBody}>
        {ready ? (
          <section
            className={`${styles.panel} ${styles.hpCard} ${styles.amCard}`}
            aria-labelledby="agent-heading"
          >
            <h2 id="agent-heading" className={styles.hpLegendTitle}>
              Allow “{ready.client.name}” to edit the portfolio?
            </h2>
            <p>
              It will be able to read everything in the admin, including drafts, and to create,
              change, publish and remove notes and edit the homepage as you. It cannot change admin
              accounts or sign-in.
            </p>
            <p className={styles.hpNote}>
              You will return to{' '}
              <strong>{new URL(ready.redirectUri).host || ready.redirectUri}</strong>. The agent
              chose its own name, so allow it only if you just started this yourself.
            </p>
            <form
              method="post"
              action="/admin/api/agents/decision/"
              className={styles.connectActions}
            >
              <input type="hidden" name="request" value={query} />
              <button className="button-primary" name="decision" value="allow">
                Allow
              </button>
              <button className="button-secondary" name="decision" value="deny">
                Don’t allow
              </button>
            </form>
          </section>
        ) : (
          <section className={`${styles.panel} ${styles.hpCard} ${styles.amCard}`}>
            <p>
              {request && 'message' in request
                ? request.message
                : 'No agent is waiting. Start the connection again from your agent.'}
            </p>
            <Link className="button-secondary" href="/admin/admins/">
              Admin management
            </Link>
          </section>
        )}
      </AdminSection>
    </AdminMain>
  );
}
