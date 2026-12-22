// Renders a public note and the saved admin preview from the same article layout.
import { noteNumber } from '@/lib/research-order';
import { RichContent } from './RichContent';
import { ResearchAttachments } from './ResearchAttachments';
import Link from 'next/link';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import type { Research } from '@/lib/content-schema';
import { formatNoteDate } from '@/lib/content';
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
  const created = note.status === 'sample' ? 'Example created' : 'Published';
  const contents = [
    { id: 'question', label: 'The question' },
    ...note.sections.map((section, index) => ({
      id: `section-${index + 1}`,
      label: section.heading,
    })),
    ...(note.attachments.length ? [{ id: 'sheets', label: 'Sheets & models' }] : []),
    ...(note.sources.length ? [{ id: 'sources', label: 'Sources' }] : []),
  ];

  return (
    <main className="public-page article-page" id="main">
      <div className="public-section">
        <header className="public-frame article-heading">
          <Link className="text-link back-link" href={back.href}>
            {back.label}
          </Link>
          {notice}
          <h1 id="top" tabIndex={-1}>
            {note.title}
          </h1>
          <p>{note.summary}</p>
          <div className="article-meta">
            <span>
              {created} <time dateTime={note.publishedAt}>{formatNoteDate(note.publishedAt)}</time>
            </span>
            {note.updatedAt && note.updatedAt !== note.publishedAt && (
              <span>
                Updated <time dateTime={note.updatedAt}>{formatNoteDate(note.updatedAt)}</time>
              </span>
            )}
            <span className="article-meta-category">{note.category}</span>
          </div>
        </header>
      </div>
      {/* Full bleed: the band spans the page (or the admin preview pane), outside the frame. */}
      <div className="public-section article-cover">
        <ResearchArt cover={note.cover} surface="band" number={noteNumber(note, number)} />
        {note.cover?.type === 'image' && note.cover.unsplash && (
          <p className="public-wide image-credit article-cover-credit">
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
      </div>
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
          <section className="article-question" id="question" aria-labelledby="question-title">
            <h2 id="question-title">The question</h2>
            <p>{note.question}</p>
          </section>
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
