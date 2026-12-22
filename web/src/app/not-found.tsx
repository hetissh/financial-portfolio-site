// Offers a way back to the portfolio when a page or note cannot be found.
import Image from 'next/image';
import Link from 'next/link';

// No metadata export: the bundled Next 16 docs document metadata only for layout, page and
// global-not-found files, so the tab keeps the site title and Next adds robots noindex itself.
export default function NotFound() {
  return (
    <main id="main" className="public-page not-found">
      <section className="public-section" aria-labelledby="top">
        <div className="public-frame not-found-inner">
          <div className="not-found-copy">
            {/* Back to top focuses #top, so the heading stays programmatically focusable. */}
            <h1 id="top" tabIndex={-1}>
              A little off the page
            </h1>
            <p>This page has moved or never existed. The notebook is still here.</p>
            <div className="not-found-actions">
              <Link className="button-primary" href="/">
                Go to home
              </Link>
              <Link className="button-secondary" href="/research/">
                Browse the research
              </Link>
            </div>
          </div>
          <div className="art-frame not-found-art">
            <Image
              src="/images/working-papers/off-the-page.png"
              width={240}
              height={186}
              alt="A one-bit dithered empty archway with steps, and a loose page on a chequered floor."
            />
          </div>
        </div>
      </section>
    </main>
  );
}
