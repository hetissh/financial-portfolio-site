// Builds the public home page from validated profile and visible research.
import { profileJourney } from '@/lib/profile-sections';
import Link from 'next/link';
import type { Metadata } from 'next';
import { BookOpen } from 'lucide-react';
import { HomeHero } from '@/components/HomeHero';
import { loadPublicContent } from '@/lib/content';
import { ResearchCard } from '@/components/ResearchCard';
import { ResearchRail } from '@/components/ResearchRail';
import { HomeCredentials } from '@/components/HomeCredentials';
import { HomeModel } from '@/components/HomeModel';
import { runtimeSetting } from '@/lib/runtime-env';
import { canonicalPath } from '@/lib/metadata-url';
export function generateMetadata(): Metadata {
  return { alternates: canonicalPath(runtimeSetting('SITE_URL'), '/') };
}
export default async function Home() {
  const { profile, research } = await loadPublicContent();
  const journey = profileJourney(profile);
  const selected = research.filter((item) => item.featuredOrder !== undefined);
  const featured = selected.length ? selected : research;
  return (
    <main id="main" className="public-page">
      <HomeHero profile={profile} research={research} />
      <HomeModel />
      <section id="research" className="public-section" aria-labelledby="research-title">
        <div className="public-frame selected-research">
          <div className="section-heading">
            <h2 id="research-title">Selected research</h2>
            <p className="section-intro">
              {journey.researchLead} {journey.researchAccent}
            </p>
          </div>
          {featured.length ? (
            <ResearchRail count={featured.length}>
              {featured.map((item) => (
                <li key={item.id}>
                  <ResearchCard
                    item={item}
                    number={research.findIndex((note) => note.id === item.id) + 1}
                  />
                </li>
              ))}
            </ResearchRail>
          ) : (
            <div className="empty-state">
              <BookOpen size={28} aria-hidden="true" />
              <h3>The notebook is taking shape.</h3>
              <p>Research will appear here as it is published.</p>
            </div>
          )}
          {/* One link, last in the DOM: grid areas place it top right on wide screens and
              under the swipe rail on phones, as on the boards. */}
          <Link className="text-link selected-research-all" href="/research/">
            View all research
          </Link>
        </div>
      </section>
      <HomeCredentials profile={profile} />
    </main>
  );
}
