// Builds the public home page from validated profile and visible research.
import { profileJourney } from '@/lib/profile-sections';
import Link from 'next/link';
import type { Metadata } from 'next';
import { BookOpen } from 'lucide-react';
import { HomeHero } from '@/components/HomeHero';
import { loadPublicContent } from '@/lib/content';
import { HomeCredentials } from '@/components/HomeCredentials';
import { HomeModel } from '@/components/HomeModel';
import { ResearchTicket } from '@/components/ResearchTicket';
import { SelectedResearch } from '@/components/SelectedResearch';
import { runtimeSetting } from '@/lib/runtime-env';
import { canonicalPath } from '@/lib/metadata-url';
import { HOME_PAGE_LIMIT, homePageNotes } from '@/lib/home-selection';
export function generateMetadata(): Metadata {
  return { alternates: canonicalPath(runtimeSetting('SITE_URL'), '/') };
}
export default async function Home() {
  const { profile, research } = await loadPublicContent();
  const journey = profileJourney(profile);
  // At most three: the notes ticked in admin, else the first three in notebook order.
  const featured = new Set(homePageNotes(research).map((note) => note.id));
  const counts = new Map<string, number>();
  const entries = research.flatMap((item, index) => {
    const position = (counts.get(item.category) ?? 0) + 1;
    counts.set(item.category, position);
    // Notes no chip can show are left out, so a long notebook does not swell the page.
    if (!featured.has(item.id) && position > HOME_PAGE_LIMIT) return [];
    return {
      id: item.id,
      category: item.category,
      featured: featured.has(item.id),
      ticket: <ResearchTicket item={item} number={index + 1} />,
    };
  });
  return (
    <main id="main" className="public-page">
      <HomeHero profile={profile} />
      <HomeModel heading={profile.modelHeading} text={profile.modelText} />
      <div className="seam seam-up" aria-hidden="true" />
      <section
        id="research"
        className="public-wide selected-research"
        aria-labelledby="research-title"
      >
        <div className="selected-research-head">
          <div data-reveal="text">
            <h2 id="research-title">Selected research</h2>
            <p className="section-lead">
              {journey.researchLead} {journey.researchAccent}
            </p>
          </div>
          <Link className="mono-link" href="/research/">
            View all research →
          </Link>
        </div>
        {research.length ? (
          <SelectedResearch entries={entries} counts={[...counts]} total={research.length} />
        ) : (
          <div className="empty-state">
            <BookOpen size={28} aria-hidden="true" />
            <h3>The notebook is taking shape.</h3>
            <p>Research will appear here as it is published.</p>
          </div>
        )}
      </section>
      <HomeCredentials profile={profile} />
    </main>
  );
}
