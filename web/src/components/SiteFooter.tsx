// Renders site footer links and attribution.
import Link from 'next/link';
import { BackToTop } from './BackToTop';
import { AdminEntry } from './AdminEntry';
import { runtimeSetting } from '@/lib/runtime-env';
export function SiteFooter({ name }: { name: string }) {
  return (
    <footer className="site-footer">
      <div className="public-frame footer-inner">
        <div>
          <Link href="/">{name}</Link>
          <span>A notebook, always in progress.</span>
          <span className="pattern-credit">
            Cover patterns by <a href="https://heropatterns.com/">Steve Schoger</a>, licensed{' '}
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> with adapted
            colours.
          </span>
        </div>
        <nav className="footer-actions" aria-label="Footer">
          {runtimeSetting('PORTFOLIO_ADMIN') === '1' && <AdminEntry className="text-link" />}
          <BackToTop />
        </nav>
      </div>
    </footer>
  );
}
