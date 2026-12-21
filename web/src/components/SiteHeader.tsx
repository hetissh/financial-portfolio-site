// Renders the portfolio identity and a native disclosure for narrow-screen navigation.
import { BrandMark } from '@/components/BrandMark';
import Link from 'next/link';
import { MobileNavigation } from './MobileNavigation';
import type { Profile } from '@/lib/content-schema';
import { AdminEntry } from './AdminEntry';
import { ResearchNavLink } from './ResearchNavLink';
import { profileJourney } from '@/lib/profile-sections';
import { runtimeSetting } from '@/lib/runtime-env';

export function SiteHeader({ profile, preview }: { profile: Profile; preview: boolean }) {
  const { title } = profileJourney(profile);
  const navigation = (
    <nav aria-label="Main navigation">
      <ResearchNavLink />
      {((profile.resumeVisible && profile.resume) ||
        profile.certifications.some((item) => item.visible)) && (
        <Link href="/#credentials">Credentials</Link>
      )}
      {(profile.contact?.email || profile.contactLinks.length > 0) && (
        <Link href="/#contact">Contact</Link>
      )}
      {runtimeSetting('PORTFOLIO_ADMIN') === '1' && <AdminEntry className="admin-entry" />}
    </nav>
  );
  return (
    <>
      {preview && <div className="preview-note">Portfolio preview with example research</div>}
      <header className="site-header public-section">
        <div className="public-frame header-inner">
          <Link href="/" className="brand" aria-label={`${title} home`}>
            <span className="monogram" aria-hidden="true">
              <BrandMark logo={profile.logo} monogram={profile.monogram} />
            </span>
            <span>
              {title}
              <span className="brand-role">{profile.role}</span>
            </span>
          </Link>
          <div className="desktop-nav">{navigation}</div>
          <MobileNavigation>{navigation}</MobileNavigation>
        </div>
      </header>
    </>
  );
}
