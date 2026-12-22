// Introduces the portfolio owner over the School of Athens band and lists the latest notes.
import Link from 'next/link';
import type { Profile, Research } from '@/lib/content-schema';
import { formatDate } from '@/lib/content';
import { noteNumber } from '@/lib/research-order';
import { profileJourney } from '@/lib/profile-sections';
import { visitorAssetUrl } from '@/lib/cloud/assets';

const latestCount = 4;
// About this many characters of the 148 px title fit one line of the band; longer titles
// (portfolioTitle allows 70) switch to a smaller size so they stay on the dense middle band.
export const longHeroTitle = 24;
const wideSprite = '/images/working-papers/school-of-athens.png';
const portraitSprite = '/images/working-papers/school-of-athens-portrait.png';

export function HomeHero({ profile, research }: { profile: Profile; research: Research[] }) {
  const { title, description } = profileJourney(profile);
  const resume = profile.resumeVisible ? profile.resume : undefined;
  // Note numbers follow notebook order, so they are resolved before sorting by date.
  const latest = research
    .map((note, index) => ({ note, number: noteNumber(note, index + 1) }))
    .sort((a, b) => b.note.publishedAt.localeCompare(a.note.publishedAt))
    .slice(0, latestCount);

  return (
    <section className="home-hero public-section" aria-labelledby="top">
      {/* The art is a CSS sprite, which the browser would find late. React hoists these into
          <head>; media keeps each device to the one sprite it draws. */}
      <link
        rel="preload"
        as="image"
        href={wideSprite}
        media="(min-width: 641px)"
        fetchPriority="high"
      />
      <link
        rel="preload"
        as="image"
        href={portraitSprite}
        media="(max-width: 640px)"
        fetchPriority="high"
      />
      <div className={`home-hero-art${title.length > longHeroTitle ? ' is-long' : ''}`}>
        {/* Back to top focuses #top, so the heading stays programmatically focusable. */}
        <h1 id="top" tabIndex={-1}>
          {title}
        </h1>
        <p className="home-hero-role">{profile.role}</p>
        {/* After the heading so screen readers announce the title before the artwork. */}
        <span
          className="home-hero-art-label"
          role="img"
          aria-label="One-bit dithered detail of Raphael’s School of Athens: philosophers gathered on the steps beneath arches, its top and bottom edges breaking into pixel blocks."
        />
      </div>
      <div className="public-frame home-hero-inner">
        <div className="home-hero-copy">
          <p className="home-hero-intro">{description}</p>
          <div className="home-hero-actions">
            <Link className="button-primary" href="/research/">
              Read the research
            </Link>
            {resume && (
              <a
                className="button-secondary"
                href={visitorAssetUrl(resume)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {profile.resumeLabel || 'View résumé'}
              </a>
            )}
          </div>
          <p className="home-hero-credit">
            Background: after Raphael’s <cite>The School of Athens</cite> (1509–1511), dithered to
            one bit.
          </p>
        </div>
        {latest.length > 0 && (
          <nav className="home-ledger" aria-labelledby="ledger-title">
            <h2 id="ledger-title">Latest notes</h2>
            <ol>
              {latest.map(({ note, number }) => (
                <li key={note.id}>
                  <Link href={`/research/${note.slug}/`}>
                    <span className="home-ledger-number">{number}</span>
                    <span className="home-ledger-title">{note.title}</span>
                    <span className="home-ledger-date">
                      {note.status === 'sample' ? 'Example' : formatDate(note.publishedAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
            <p className="home-ledger-count">
              {research.length} {research.length === 1 ? 'note' : 'notes'} in the notebook
            </p>
          </nav>
        )}
      </div>
    </section>
  );
}
