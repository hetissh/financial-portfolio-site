// Draws a selected note as a ticket: a cover stub, a perforation and the note's summary.
import Link from 'next/link';
import type { Research } from '@/lib/content-schema';
import { formatNoteDate } from '@/lib/content';
import { readingMinutes } from '@/lib/reading-time';
import { entryLabel, noteNumber } from '@/lib/research-order';
import { ArrowIcon } from './ArrowIcon';
import { ResearchArt } from './ResearchArt';

export function ResearchTicket({ item, number }: { item: Research; number: number }) {
  const label = noteNumber(item, number);
  const credit = item.cover?.type === 'image' ? item.cover.unsplash : undefined;
  return (
    <article>
      <Link className="ticket" href={`/research/${item.slug}/`}>
        <div className="ticket-stub">
          <ResearchArt cover={item.cover} number={label} />
          <div className="ticket-meta data-label">
            <strong>{entryLabel(label)}</strong>
            <span>
              {/* The board shows day and month; the year is kept so older notes are not misread. */}
              {formatNoteDate(item.publishedAt)} · {readingMinutes(item)} min
            </span>
          </div>
        </div>
        <div className="ticket-body">
          <span className="data-label">{item.category}</span>
          <h3>{item.title}</h3>
          <p>{item.summary}</p>
          <div className="ticket-foot">
            <span className="data-label">
              {item.status === 'sample' ? 'Example note' : 'Research note'}
            </span>
            <span className="ticket-action" aria-hidden="true">
              Read the note
              <ArrowIcon />
            </span>
          </div>
        </div>
      </Link>
      {credit && (
        <p className="image-credit">
          Photo by{' '}
          <a href={credit.photographerUrl} target="_blank" rel="noreferrer">
            {credit.photographer}
          </a>{' '}
          on{' '}
          <a href={credit.photoUrl} target="_blank" rel="noreferrer">
            Unsplash
          </a>
        </p>
      )}
    </article>
  );
}
