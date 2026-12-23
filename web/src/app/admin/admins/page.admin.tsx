// Lists the only two admin account slots and provides controlled access changes.
import { cloudAdminEnabled, requireAdminPage } from '@/lib/admin/auth';
import { publicAdmins } from '@/lib/admin/auth-store';
import { cloudPublicAdmins } from '@/lib/cloud/admins';
import { AdminAccounts } from '@/components/admin/AdminAccounts';
import { AdminMain, AdminSection } from '@/components/admin/AdminSection';
import { AdminPageHead, AdminPageIntro, AdminPageTitle } from '@/components/admin/AdminPageHead';
import styles from '@/components/admin/admin.module.css';

export const metadata = { title: 'Admin management' };
export default async function AdminManagementPage() {
  const current = await requireAdminPage();
  // In the Cloudflare admin, Access decides sign-in: the password and email forms are hidden.
  const cloud = cloudAdminEnabled();
  return (
    <AdminMain>
      <AdminPageHead>
        <AdminPageTitle>Admin management</AdminPageTitle>
        <AdminPageIntro>Who can sign in and edit the portfolio.</AdminPageIntro>
      </AdminPageHead>
      <AdminSection className={styles.amBody}>
        <AdminAccounts
          initial={cloud ? await cloudPublicAdmins() : publicAdmins()}
          currentId={current.id}
          signIn={cloud ? 'access' : 'password'}
        />
      </AdminSection>
    </AdminMain>
  );
}
