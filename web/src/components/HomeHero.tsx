// Opens the home page on the navy stage: School of Athens, the title and example data cards.
import Link from 'next/link';
import type { Profile } from '@/lib/content-schema';
import { baseModelRate, formatChange, formatCrore, presentValue } from '@/lib/home-model';
import { profileJourney } from '@/lib/profile-sections';
import { visitorAssetUrl } from '@/lib/cloud/assets';
import { ArrowIcon } from './ArrowIcon';
import { HeroStage } from './HeroStage';
import { RollLabel } from './RollLabel';

// Titles longer than this (portfolioTitle allows 70 characters) wrap at a smaller size.
export const longHeroTitle = 24;
const background = '/images/working-papers/school-of-athens-full.png';

/**
 * The first two cards quote the example model further down the page. The other two are fixed
 * design copy. All four are decoration, say "Example" and are hidden from assistive technology.
 */
const cards = [
  {
    label: 'Model · DCF',
    value: `₹${formatCrore(presentValue(baseModelRate))} Cr`,
    detail: `PV at ${baseModelRate}%`,
    tone: 'link',
    line: '6,30 18,26 30,27 42,18 54,20 66,10 78,6',
  },
  {
    label: 'Sensitivity',
    value: formatChange(presentValue(baseModelRate + 1), presentValue(baseModelRate)),
    detail: '+1 pt on the rate',
    tone: 'loss',
    line: '6,8 18,12 30,14 42,20 54,22 66,27 78,30',
  },
  {
    label: 'Retail',
    value: '61 days',
    detail: 'inventory',
    tone: 'gain',
    line: '6,20 18,16 30,22 42,14 54,18 66,12 78,15',
  },
  {
    label: 'Cash',
    value: '92%',
    detail: 'cash conversion',
    tone: 'gain',
    line: '6,28 18,24 30,20 42,22 54,14 66,12 78,8',
  },
];

export function HomeHero({ profile }: { profile: Profile }) {
  const { title, description } = profileJourney(profile);
  const resume = profile.resumeVisible ? profile.resume : undefined;

  return (
    <HeroStage className="stage home-hero" aria-labelledby="top">
      {/* The art is a CSS background, which the browser would find late; React hoists this into
          <head>. */}
      <link rel="preload" as="image" href={background} fetchPriority="high" />
      <div className="home-hero-art" aria-hidden="true" />
      <div className="home-hero-shade" aria-hidden="true" />
      <div className="home-hero-cards" aria-hidden="true">
        {cards.map((card) => (
          <div key={card.label} className="data-card">
            <span className="data-card-label">{card.label}</span>
            <span className="data-card-value">{card.value}</span>
            <span className="data-card-detail" data-tone={card.tone}>
              {card.detail}
            </span>
            <svg viewBox="0 0 84 36">
              <polyline points={card.line} />
            </svg>
            <span className="data-card-label data-card-flag">Example</span>
          </div>
        ))}
      </div>
      <div className="home-hero-title">
        <div className="home-hero-copy">
          <p className="data-label">{profile.role}</p>
          {/* Back to top focuses #top, so the heading stays programmatically focusable. */}
          <h1
            id="top"
            tabIndex={-1}
            className={title.length > longHeroTitle ? 'is-long' : undefined}
          >
            {title}
          </h1>
          <p className="home-hero-intro">{description}</p>
          <div className="stage-actions">
            <Link className="stage-button" href="/research/">
              <RollLabel>Read the research</RollLabel>
              <ArrowIcon />
            </Link>
            {resume && (
              <a
                className="stage-button stage-button-quiet"
                href={visitorAssetUrl(resume)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <RollLabel>{profile.resumeLabel || 'View résumé'}</RollLabel>
              </a>
            )}
          </div>
        </div>
      </div>
      {/* After the heading so screen readers announce the title before the artwork. */}
      <span
        className="sr-only"
        role="img"
        aria-label="One-bit dithered detail of Raphael’s School of Athens (1509–1511): philosophers gathered beneath the arches, the top and bottom edges breaking into pixel blocks."
      />
    </HeroStage>
  );
}
