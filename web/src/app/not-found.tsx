// Offers a way back to the portfolio when a page or note cannot be found.
import Image from 'next/image';
import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main" className="public-page not-found">
      <div className="public-frame not-found-inner">
        <div>
          <h1 id="top" tabIndex={-1}>
            A little off the page
          </h1>
          <p>This page has moved or never existed. The notebook is still here.</p>
          <div className="home-hero-actions">
            <Link className="button-primary" href="/">
              Go to home
            </Link>
            <Link className="button-secondary" href="/research/">
              Browse the research
            </Link>
          </div>
        </div>
        <div className="art-frame">
          <Image
            src="/images/working-papers/off-the-page.png"
            width={240}
            height={186}
            alt="An empty archway and a loose page on a chequered floor."
          />
        </div>
      </div>
    </main>
  );
}
