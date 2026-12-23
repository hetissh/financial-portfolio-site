// Renders a research note card with its saved cover and notebook number.
import { entryLabel, noteNumber } from '@/lib/research-order';
import Link from 'next/link';
import type { Research } from '@/lib/content-schema';
import { ArrowIcon } from './ArrowIcon';
import { ResearchArt } from './ResearchArt';
export function ResearchCard({
  item,
  number,
  privatePreview = false,
  headingLevel = 3,
}: {
  item: Research;
  number: number;
  privatePreview?: boolean;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <article className="research-card">
      <Link className="card-link" data-tilt href={`/research/${item.slug}/`}>
        <ResearchArt
          cover={item.cover}
          number={noteNumber(item, number)}
          privatePreview={privatePreview}
        />
        <div className="card-meta">
          <span>{item.category}</span>
          <span>{entryLabel(noteNumber(item, number))}</span>
        </div>
        <Heading>{item.title}</Heading>
        <p>{item.summary}</p>
        <div className="card-foot">
          <span>{item.status === 'sample' ? 'Example note' : 'Research note'}</span>
          <span>
            Read the note
            <ArrowIcon />
          </span>
        </div>
      </Link>
      {item.cover?.type === 'image' && item.cover.unsplash && (
        <p className="image-credit">
          Photo by{' '}
          <a href={item.cover.unsplash.photographerUrl} target="_blank" rel="noreferrer">
            {item.cover.unsplash.photographer}
          </a>{' '}
          on{' '}
          <a href={item.cover.unsplash.photoUrl} target="_blank" rel="noreferrer">
            Unsplash
          </a>
        </p>
      )}
    </article>
  );
}
