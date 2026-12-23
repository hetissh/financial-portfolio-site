// Split-screen shell for sign-in and account recovery: brand and form beside the one-bit rider art.
import Link from 'next/link';
import type { LogoStyle } from '@/lib/content-schema';
import { BrandMark } from '@/components/BrandMark';
import styles from './admin.module.css';

/**
 * Wraps the login, forgot-password, reset-password and confirm-email pages, which render no
 * site header or footer (VisitorOnly). The brand links back to the public site. The form
 * component inside supplies the page's <main>, so the shell adds only the brand (in a banner
 * landmark) and the decorative painting, which is a CSS background and hidden from assistive
 * technology because it carries no information. On narrow screens the painting becomes a band
 * above the form while the DOM keeps the form first, so reading and tab order are unchanged.
 */
export function SignInShell({
  title,
  logo,
  monogram,
  children,
}: {
  title: string;
  logo?: LogoStyle;
  monogram: string;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.authShell} data-admin-surface>
      <div className={styles.authColumn}>
        <header>
          <Link href="/" className={`brand ${styles.authBrand}`} aria-label={`${title} home`}>
            <span className="monogram" aria-hidden="true">
              <BrandMark logo={logo} monogram={monogram} />
            </span>
            <span>{title}</span>
          </Link>
        </header>
        {children}
      </div>
      <div className={styles.authArt} aria-hidden="true" />
    </div>
  );
}
