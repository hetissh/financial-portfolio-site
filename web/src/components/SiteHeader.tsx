// Renders the fixed capsule navigation and the preview strip.
import { BrandMark } from '@/components/BrandMark';
import Link from 'next/link';
import type { Profile } from '@/lib/content-schema';
import { AdminEntry } from './AdminEntry';
import { MotionToggle } from './MotionToggle';
import { ResearchNavLink } from './ResearchNavLink';
import { RollLabel } from './RollLabel';
import { profileJourney } from '@/lib/profile-sections';
import { runtimeSetting } from '@/lib/runtime-env';

/**
 * The capsule floats over each page's opening stage. Phones keep the badge, Research and
 * the motion switch, as on the phone boards; Credentials and Contact are sections of the page
 * itself. The combined site's Admin link stays at every width.
 */
export function SiteHeader({ profile, preview }: { profile: Profile; preview: boolean }) {
  const { title } = profileJourney(profile);
  return (
    // The preview strip is a site-wide notice, so it sits inside the banner landmark: content
    // outside every landmark is missed by screen-reader landmark navigation (axe 'region').
    <header className="site-header">
      {preview && <div className="preview-note">Portfolio preview with example research</div>}
      <div className="capsule-dock">
        <nav className="capsule" aria-label="Main navigation">
          <Link href="/" className="capsule-brand" aria-label={`${title} home`}>
            <BrandMark logo={profile.logo} monogram={profile.monogram} />
          </Link>
          <ResearchNavLink />
          {((profile.resumeVisible && profile.resume) ||
            profile.certifications.some((item) => item.visible)) && (
            <Link href="/#credentials" className="capsule-wide">
              <RollLabel>Credentials</RollLabel>
            </Link>
          )}
          {(profile.contact?.email || profile.contactLinks.length > 0) && (
            <Link href="/#contact" className="capsule-wide">
              <RollLabel>Contact</RollLabel>
            </Link>
          )}
          {runtimeSetting('PORTFOLIO_ADMIN') === '1' && (
            <AdminEntry className="capsule-admin">
              <RollLabel>Admin</RollLabel>
            </AdminEntry>
          )}
          <MotionToggle />
        </nav>
      </div>
    </header>
  );
}
