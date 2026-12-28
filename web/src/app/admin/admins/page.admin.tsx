// Lists the only two admin account slots, with controlled access changes and the agent and LinkedIn cards.
import { headers } from 'next/headers';
import { allowedAdminOrigin, cloudAdminEnabled } from '@/lib/admin/auth';
import { requireAdminPageAccess } from '@/lib/admin/page-auth';
import { publicAdmins } from '@/lib/admin/auth-store';
import { cloudPublicAdmins } from '@/lib/cloud/admins';
import { readLinkedInStatus } from '@/lib/linkedin/connection';
import { linkedinAttention } from '@/lib/linkedin/publication';
import { isLinkedInOutcome } from '@/lib/linkedin/status';
import { agentStore } from '@/lib/mcp/grants';
import { AdminAccounts } from '@/components/admin/AdminAccounts';
import { AgentsCard, type ConnectedAgent } from '@/components/admin/AgentsCard';
import { AdminMain, AdminSection } from '@/components/admin/AdminSection';
import { AdminPageHead, AdminPageIntro, AdminPageTitle } from '@/components/admin/AdminPageHead';
import { LinkedInCard } from '@/components/admin/LinkedInCard';
import styles from '@/components/admin/admin.module.css';

export const metadata = { title: 'Admin management' };

/** A LinkedIn fault, such as a migration not applied yet, must not take admin access down. */
async function linkedinOrNull() {
  try {
    return { status: await readLinkedInStatus(), attention: await linkedinAttention() };
  } catch (error) {
    console.error('Unable to load the LinkedIn status', error);
    return null;
  }
}

/** As with LinkedIn, a fault here must not take admin access down. */
async function agentsOrNull(names: Map<string, string>): Promise<ConnectedAgent[] | null> {
  try {
    return (await agentStore().grants(Date.now())).map((grant) => ({
      id: grant.id,
      name: grant.clientName,
      adminName: names.get(grant.adminId) ?? grant.adminId,
      connectedAt: grant.createdAt,
      lastUsedAt: grant.lastUsedAt,
    }));
  } catch (error) {
    console.error('Unable to load the connected agents', error);
    return null;
  }
}

export default async function AdminManagementPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const current = await requireAdminPageAccess('/admin/admins/');
  // In the Cloudflare admin, Clerk decides sign-in: the password and email forms are hidden.
  const cloud = cloudAdminEnabled();
  const admins = cloud ? await cloudPublicAdmins() : publicAdmins();
  // LinkedIn needs the Worker's database and secrets, so the local admin does not show it.
  const linkedin = cloud ? await linkedinOrNull() : null;
  const outcome = (await searchParams).linkedin;
  const agents = await agentsOrNull(new Map(admins.map((admin) => [admin.id, admin.name])));
  const origin = allowedAdminOrigin((await headers()).get('host'));
  return (
    <AdminMain>
      <AdminPageHead>
        <AdminPageTitle>Admin management</AdminPageTitle>
        <AdminPageIntro>Who can sign in and edit the portfolio.</AdminPageIntro>
      </AdminPageHead>
      <AdminSection className={styles.amBody}>
        <AdminAccounts
          initial={admins}
          currentId={current.id}
          signIn={cloud ? 'clerk' : 'password'}
        >
          <AgentsCard address={`${origin}/mcp/`} agents={agents} />
          {cloud && (
            <LinkedInCard
              initial={linkedin?.status ?? null}
              attention={linkedin?.attention}
              currentId={current.id}
              connectedByName={
                admins.find((admin) => admin.id === linkedin?.status.connection?.connectedBy)?.name
              }
              outcome={isLinkedInOutcome(outcome) ? outcome : undefined}
            />
          )}
        </AdminAccounts>
      </AdminSection>
    </AdminMain>
  );
}
