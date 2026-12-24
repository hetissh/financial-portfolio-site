// Opens the home page on the navy stage: School of Athens and the title.
import Link from 'next/link';
import type { Profile } from '@/lib/content-schema';
import { profileJourney } from '@/lib/profile-sections';
import { visitorAssetUrl } from '@/lib/cloud/assets';
import { ArrowIcon } from './ArrowIcon';
import { HeroStage } from './HeroStage';
import { RollLabel } from './RollLabel';

// Titles longer than this (portfolioTitle allows 70 characters) wrap at a smaller size.
export const longHeroTitle = 24;
const background = '/images/working-papers/school-of-athens-full.png';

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
