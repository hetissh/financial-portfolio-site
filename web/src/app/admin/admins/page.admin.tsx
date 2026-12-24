// Lists the only two admin account slots, with controlled access changes and the LinkedIn card.
import { cloudAdminEnabled, requireAdminPage } from '@/lib/admin/auth';
import { publicAdmins } from '@/lib/admin/auth-store';
import { cloudPublicAdmins } from '@/lib/cloud/admins';
import { readLinkedInStatus } from '@/lib/linkedin/connection';
import { linkedinAttention } from '@/lib/linkedin/publication';
import { isLinkedInOutcome } from '@/lib/linkedin/status';
import { AdminAccounts } from '@/components/admin/AdminAccounts';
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

export default async function AdminManagementPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const current = await requireAdminPage();
  // In the Cloudflare admin, Access decides sign-in: the password and email forms are hidden.
  const cloud = cloudAdminEnabled();
  const admins = cloud ? await cloudPublicAdmins() : publicAdmins();
  // LinkedIn needs the Worker's database and secrets, so the local admin does not show it.
  const linkedin = cloud ? await linkedinOrNull() : null;
  const outcome = (await searchParams).linkedin;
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
          signIn={cloud ? 'access' : 'password'}
        >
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
