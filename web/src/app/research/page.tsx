// Presents the public research archive in saved notebook order.
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate, loadPublicContent } from '@/lib/content';
import { ResearchArchive } from '@/components/ResearchArchive';
import { ResearchCard } from '@/components/ResearchCard';
import { SceneArt } from '@/components/SceneArt';
import { noteNumber } from '@/lib/research-order';
import { runtimeSetting } from '@/lib/runtime-env';
import { canonicalPath } from '@/lib/metadata-url';

export function generateMetadata(): Metadata {
  return {
    title: 'The research notebook',
    description: 'Research notes on businesses, assumptions, and asking better questions.',
    alternates: canonicalPath(runtimeSetting('SITE_URL'), '/research/'),
  };
}

export default async function ResearchIndex() {
  const { research } = await loadPublicContent();
  const examples = research.some((item) => item.status === 'sample');

  return (
    <main className="public-page index-page" id="main">
      <div className="public-section">
        <div className="public-frame index-hero">
          <div className="index-heading">
            <Link className="text-link back-link" href="/">
              Back home
            </Link>
            <h1 id="top" tabIndex={-1}>
              Ideas worth looking into
            </h1>
            <p>A collection of questions, frameworks, and considered perspectives.</p>
            <p className="index-total">
              {research.length} {research.length === 1 ? 'note' : 'notes'}
              {examples ? ', including examples' : ''}
            </p>
          </div>
          <div className="index-illustration">
            {/* Fixed design chrome, not content: the hero always shows the magic square. */}
            <div className="art-frame">
              <SceneArt scene="magic-square" eager />
            </div>
          </div>
        </div>
      </div>
      {research.length ? (
        <ResearchArchive
          entries={research.map((item, index) => ({
            id: item.id,
            slug: item.slug,
            title: item.title,
            category: item.category,
            searchableText: [item.title, item.summary, item.question, item.category, ...item.tags]
              .join(' ')
              .toLowerCase(),
            number: noteNumber(item, index + 1),
            label: item.status === 'sample' ? 'Example' : formatDate(item.publishedAt),
            card: <ResearchCard item={item} number={index + 1} headingLevel={2} />,
          }))}
        />
      ) : (
        <div className="public-section">
          <div className="public-frame archive-results">
            <div className="empty-state">
              <h2>The notebook is taking shape.</h2>
              <p>Research will appear here as it is published.</p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
