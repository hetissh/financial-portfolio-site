// Presents the public research archive in saved notebook order.
import type { Metadata } from 'next';
import { formatDate, loadPublicContent } from '@/lib/content';
import { ResearchArchive } from '@/components/ResearchArchive';
import { ResearchCard } from '@/components/ResearchCard';
import { ResearchArt } from '@/components/ResearchArt';
import { ResearchWall } from '@/components/ResearchWall';
import { entryLabel, noteNumber } from '@/lib/research-order';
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
      <section className="stage index-stage" aria-labelledby="top">
        <div className="index-stage-art" aria-hidden="true" />
        {/* The heading comes before the wall in the DOM; CSS draws it underneath. */}
        <div className="index-stage-foot">
          <div className="public-wide">
            <p className="data-label">
              {research.length} {research.length === 1 ? 'note' : 'notes'}
              {examples ? ', including examples' : ''}
            </p>
            <h1 id="top" tabIndex={-1}>
              Ideas worth looking into
            </h1>
            <p>A collection of questions, frameworks, and considered perspectives.</p>
          </div>
        </div>
        {research.length > 0 && (
          <ResearchWall
            notes={research.map((item, index) => {
              const number = noteNumber(item, index + 1);
              return {
                id: item.id,
                slug: item.slug,
                title: item.title,
                category: item.category,
                entry: entryLabel(number),
                art: <ResearchArt cover={item.cover} number={number} />,
              };
            })}
          />
        )}
      </section>
      <div className="seam seam-up" aria-hidden="true" />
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
        <div className="public-wide archive-results">
          <div className="empty-state">
            <h2>The notebook is taking shape.</h2>
            <p>Research will appear here as it is published.</p>
          </div>
        </div>
      )}
    </main>
  );
}
