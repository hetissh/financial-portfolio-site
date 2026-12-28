// Applies the protected admin shell without adding admin routes to the public export.
import type { Metadata } from 'next';
import { cloudAdminEnabled } from '@/lib/admin/auth';
import { requireAdminPageAccess } from '@/lib/admin/page-auth';
import { adminContent } from '@/lib/admin/data-source';
import { clerkConfig } from '@/lib/cloud/clerk';
import { profileJourney } from '@/lib/profile-sections';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { ClerkAdminProvider } from '@/components/admin/ClerkAdminProvider';
import styles from '@/components/admin/admin.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s — Admin' },
  robots: { index: false, follow: false },
};

/**
 * Every protected page renders inside this shell: the admin header, then the page's own <main>.
 * The root layout leaves the visitor header, contact band and footer out of admin routes
 * (VisitorOnly), so this header is the only one. `data-admin-surface` opts the shell into the
 * shared public buttons, text links and focus ring; `data-admin-shell` lets it fill the window.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminPageAccess();
  // Saved (admin) content, not the public build's, so a renamed portfolio shows at once.
  const { profile } = await adminContent();
  const cloud = cloudAdminEnabled();
  const publishableKey = cloud ? clerkConfig()?.publishableKey : undefined;
  const shell = (
    <div className={styles.shell} data-admin-shell data-admin-surface>
      <AdminHeader
        title={profileJourney(profile).title}
        logo={profile.logo}
        monogram={profile.monogram}
        adminName={admin.name}
        cloud={Boolean(publishableKey)}
      />
      {children}
    </div>
  );
  if (publishableKey) {
    return <ClerkAdminProvider publishableKey={publishableKey}>{shell}</ClerkAdminProvider>;
  }
  return shell;
}
