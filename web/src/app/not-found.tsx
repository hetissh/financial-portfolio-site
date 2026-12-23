// Offers a way back to the portfolio when a page or note cannot be found.
import Link from 'next/link';
import { ArrowIcon } from '@/components/ArrowIcon';
import { ScatterArt } from '@/components/ScatterArt';

// No metadata export: the bundled Next 16 docs document metadata only for layout, page and
// global-not-found files, so the tab keeps the site title and Next adds robots noindex itself.
export default function NotFound() {
  return (
    <main id="main" className="public-page not-found">
      <section className="stage not-found-stage" aria-labelledby="top">
        <div className="public-wide not-found-inner">
          <div className="not-found-copy">
            {/* Back to top focuses #top, so the heading stays programmatically focusable. */}
            <h1 id="top" tabIndex={-1}>
              A little off the page
            </h1>
            <p className="not-found-lead">
              This page has moved or never existed. The notebook is still here.
            </p>
            <div className="stage-actions">
              <Link className="stage-button" href="/">
                Go to home
                <ArrowIcon />
              </Link>
              <Link className="stage-button stage-button-quiet" href="/research/">
                Browse the research
              </Link>
            </div>
            <div className="not-found-note" aria-hidden="true">
              <span className="polyhedron" />
              <span className="data-label">
                Dürer’s polyhedron, still turning. Move over the arch to scatter it.
              </span>
            </div>
          </div>
          <ScatterArt description="A one-bit dithered empty archway with steps, and a loose page on a chequered floor." />
        </div>
      </section>
    </main>
  );
}
