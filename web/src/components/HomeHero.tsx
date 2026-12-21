// Introduces the portfolio owner and orders the latest visible notes by publication date.
import Link from 'next/link';
import type { Profile, Research } from '@/lib/content-schema';
import { formatDate } from '@/lib/content';
import { noteNumber } from '@/lib/research-order';
import { profileJourney } from '@/lib/profile-sections';
import { visitorAssetUrl } from '@/lib/cloud/assets';
import Image from 'next/image';

const latestCount = 4;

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
      <div className="public-frame home-hero-inner">
        <div className="home-hero-copy">
          <h1 id="top" tabIndex={-1}>
            {title}
          </h1>
          <p className="home-hero-role">{profile.role}</p>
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
        </div>
        <figure className="hero-illustration">
          <div className="art-frame">
            <Image
              src="/images/working-papers/still-life.png"
              width={280}
              height={320}
              alt="A dithered still life with a balance, a magic square and geometric solids."
              preload
            />
          </div>
          <figcaption>
            Still life with polyhedron, sphere and magic square, after Dürer’s{' '}
            <cite>Melencolia I</cite> (1514).
          </figcaption>
        </figure>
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
