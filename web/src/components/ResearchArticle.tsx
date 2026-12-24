// Renders a public note and the saved admin preview from the same article layout.
import { entryLabel, noteNumber } from '@/lib/research-order';
import { readingMinutes } from '@/lib/reading-time';
import { RichContent } from './RichContent';
import { ResearchAttachments } from './ResearchAttachments';
import Link from 'next/link';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import type { Research } from '@/lib/content-schema';
import { formatNoteDate } from '@/lib/content';
import { ArrowIcon } from './ArrowIcon';
import { ResearchArt } from './ResearchArt';
import { ArticleContents } from './ArticleContents';
import { visitorAssetUrl } from '@/lib/cloud/assets';

export function ResearchArticle({
  note,
  next,
  back,
  notice,
  number = 1,
}: {
  number?: number;
  note: Research;
  next?: { note: Research; number: number };
  back: { href: string; label: string };
  notice?: React.ReactNode;
}) {
  const shown = noteNumber(note, number);
  const updated =
    note.updatedAt && note.updatedAt !== note.publishedAt ? note.updatedAt : undefined;
  const facts: { term: string; value: React.ReactNode; wide?: boolean }[] = [
    { term: 'Entry', value: entryLabel(shown).replace('Entry ', '') },
    { term: 'Topic', value: note.category },
    {
      term: note.status === 'sample' ? 'Created' : 'Published',
      value: <time dateTime={note.publishedAt}>{formatNoteDate(note.publishedAt)}</time>,
      // Phones show one date: the update when there is one, as on the phone board.
      wide: Boolean(updated),
    },
    ...(updated
      ? [
          {
            term: 'Updated',
            value: <time dateTime={updated}>{formatNoteDate(updated)}</time>,
          },
        ]
      : []),
    { term: 'Read', value: `${readingMinutes(note)} min` },
    ...(note.status === 'published'
      ? []
      : [{ term: 'Status', value: note.status === 'sample' ? 'Example' : 'Draft' }]),
  ];
  const contents = [
    ...note.sections.map((section, index) => ({
      id: `section-${index + 1}`,
      label: section.heading,
    })),
    ...(note.attachments.length ? [{ id: 'sheets', label: 'Sheets & models' }] : []),
    ...(note.sources.length ? [{ id: 'sources', label: 'Sources' }] : []),
  ];

  return (
    <main className="public-page article-page" id="main">
      {/* Full bleed: the stage spans the page (or the admin preview pane). */}
      <div className="stage article-stage">
        <div className="article-cover">
          <ResearchArt cover={note.cover} surface="band" number={shown} />
        </div>
        {/* The cover fades into the navy itself (stage.css), so no dither seam sits under it. */}
        <header className="public-wide article-heading">
          <Link className="back-link" href={back.href}>
            <ArrowIcon back />
            {back.label}
          </Link>
          {notice}
          <h1 id="top" tabIndex={-1}>
            {note.title}
          </h1>
          <p className="article-summary">{note.summary}</p>
          <dl className="article-facts">
            {facts.map((fact) => (
              <div key={fact.term} data-wide={fact.wide ? '' : undefined}>
                <dt>{fact.term}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
          {note.cover?.type === 'image' && note.cover.unsplash && (
            <p className="article-cover-credit">
              Photo by{' '}
              <a href={note.cover.unsplash.photographerUrl} target="_blank" rel="noreferrer">
                {note.cover.unsplash.photographer}
              </a>{' '}
              on{' '}
              <a href={note.cover.unsplash.photoUrl} target="_blank" rel="noreferrer">
                Unsplash
              </a>
            </p>
          )}
        </header>
      </div>
      <div className="seam seam-up" aria-hidden="true" />
      <div className="public-frame article-layout">
        <aside className="article-aside">
          <ArticleContents items={contents} />
        </aside>
        <article className="article-body">
          {note.status === 'sample' && (
            <p className="sample-note">
              Illustrative research exercise. This example is not a published analysis or an
              investment recommendation.
            </p>
          )}
          {/* A question or a plain statement, so it has no heading of its own. */}
          {note.question && (
            <div className="article-question" id="question">
              <p>{note.question}</p>
            </div>
          )}
          {note.sections.map((section, index) => (
            <section id={`section-${index + 1}`} key={`section-${index + 1}`}>
              <h2>{section.heading}</h2>
              {section.body ? (
                <RichContent node={section.body.doc} />
              ) : (
                section.paragraphs.map((p, paragraphIndex) => <p key={paragraphIndex}>{p}</p>)
              )}
              {section.prompts && (
                <ul className="question-list">
                  {section.prompts.map((prompt, promptIndex) => (
                    <li key={promptIndex}>{prompt}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          <ResearchAttachments attachments={note.attachments} />
          {note.sources.length > 0 && (
            <section className="sources" id="sources">
              <h2>Sources</h2>
              <ol>
                {note.sources.map((source, index) => (
                  <li key={`${source.url}-${index}`}>
                    <a href={source.url}>{source.title}</a>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {note.download && (
            <a className="button-primary" href={visitorAssetUrl(note.download)} download>
              Download research <ArrowDown size={16} aria-hidden="true" />
            </a>
          )}
          {note.tags.length > 0 && (
            <ul className="article-tags" aria-label="Tags">
              {note.tags.map((tag, index) => (
                <li key={`${tag}-${index}`}>{tag}</li>
              ))}
            </ul>
          )}
          {next && (
            <Link className="next-note" href={`/research/${next.note.slug}/`}>
              <div className="next-note-art">
                <ResearchArt cover={next.note.cover} number={noteNumber(next.note, next.number)} />
              </div>
              <span className="next-note-text">
                <small>Next note, {noteNumber(next.note, next.number)}</small>
                <span className="next-note-title">{next.note.title}</span>
              </span>
              <ArrowUpRight size={18} strokeWidth={1.8} aria-hidden="true" />
            </Link>
          )}
        </article>
      </div>
    </main>
  );
}
