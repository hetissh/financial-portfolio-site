// Renders the blue site footer: identity and the admin and back-to-top links.
import Link from 'next/link';
import { BackToTop } from './BackToTop';
import { AdminEntry } from './AdminEntry';
import { runtimeSetting } from '@/lib/runtime-env';
export function SiteFooter({ name }: { name: string }) {
  return (
    <footer className="site-footer">
      <div className="public-wide footer-inner">
        <div>
          <Link href="/">{name}</Link>
          <span>A notebook, always in progress.</span>
        </div>
        <nav className="footer-actions" aria-label="Footer">
          {runtimeSetting('PORTFOLIO_ADMIN') === '1' && <AdminEntry className="text-link" />}
          <BackToTop />
        </nav>
      </div>
    </footer>
  );
}
