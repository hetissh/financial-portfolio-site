// Draws the admin header from the admin boards: brand, section navigation, View site and Sign out.
import Link from 'next/link';
import type { LogoStyle } from '@/lib/content-schema';
import { BrandMark } from '@/components/BrandMark';
import { MobileNavigation } from '@/components/MobileNavigation';
import { AdminNav } from './AdminNav';
import { ClerkSignOutButton } from './ClerkSignOutButton';
import styles from './admin.module.css';

const IDENTITY_ID = 'admin-signed-in-as';

/** Uses a plain POST locally, and combines server revocation with Clerk sign-out in cloud mode. */
function SignOut({ className, cloud }: { className: string; cloud?: boolean }) {
  if (cloud) {
    return <ClerkSignOutButton className={className} describedBy={IDENTITY_ID} />;
  }
  return (
    <form action="/api/admin-auth/logout/" method="post">
      <button type="submit" className={className} aria-describedby={IDENTITY_ID}>
        Sign out
      </button>
    </form>
  );
}

/**
 * The header for every protected admin page. It reuses the public brand and frame on the navy
 * stage, so the admin reads as the same product. The board leaves out which of the two admins is
 * signed in; that stays available without changing the look: the phone menu opens with a
 * 'Signed in as' line, and both Sign out buttons are described by the same (hidden) sentence.
 * Below 1024 px the seven items no longer fit one row, so the navigation and actions move into
 * the menu button.
 */
export function AdminHeader({
  title,
  logo,
  monogram,
  adminName,
  cloud = false,
}: {
  title: string;
  logo?: LogoStyle;
  monogram: string;
  adminName: string;
  cloud?: boolean;
}) {
  return (
    <header className={styles.adminHeader}>
      <div className={`public-frame ${styles.headerInner}`}>
        <Link
          href="/admin/"
          className={`brand ${styles.brand}`}
          aria-label={`${title} admin overview`}
        >
          <span className="monogram" aria-hidden="true">
            <BrandMark logo={logo} monogram={monogram} />
          </span>
          <span>
            {title}
            <span className="brand-role">Admin</span>
          </span>
        </Link>
        <div className={styles.desktopNav}>
          <AdminNav />
        </div>
        <div className={styles.headerActions}>
          <Link href="/" className={styles.viewSite}>
            View site
          </Link>
          <SignOut className={styles.signOut} cloud={cloud} />
        </div>
        <MobileNavigation label="Admin menu">
          <div className={styles.menuPanel}>
            <p className={styles.menuIdentity}>Signed in as {adminName}</p>
            <AdminNav />
            <Link href="/" className={styles.menuRow}>
              View site
            </Link>
            <SignOut className={styles.menuRow} cloud={cloud} />
          </div>
        </MobileNavigation>
        <span id={IDENTITY_ID} hidden>
          Signed in as {adminName}
        </span>
      </div>
    </header>
  );
}
