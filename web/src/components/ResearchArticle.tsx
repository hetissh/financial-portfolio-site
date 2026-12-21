// Renders a public note and the saved admin preview from the same article layout.
import { noteNumber } from '@/lib/research-order';
import { RichContent } from './RichContent';
import { ResearchAttachments } from './ResearchAttachments';
import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUpRight, ChevronDown } from 'lucide-react';
import type { Research } from '@/lib/content-schema';
import { formatDate, readingTime } from '@/lib/content';
import { ResearchArt } from './ResearchArt';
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
  const onThisPage = (
    <nav aria-label="On this page">
      <ol>
        {contents.map((item) => (
          <li key={item.id}>
            <a href={`#${item.id}`}>{item.label}</a>
          </li>
        ))}
      </ol>
    </nav>
  );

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
              {created} <time dateTime={note.publishedAt}>{formatDate(note.publishedAt)}</time>
            </span>
            {note.updatedAt && note.updatedAt !== note.publishedAt && (
              <span>
                Updated <time dateTime={note.updatedAt}>{formatDate(note.updatedAt)}</time>
              </span>
            )}
            <span>{note.category}</span>
            <span>{readingTime(note)} min read</span>
          </div>
        </header>
      </div>
      <div className="public-section">
        <div className="public-frame article-cover">
          <div className="art-frame">
            <ResearchArt
              theme={note.theme}
              cover={note.cover}
              large
              number={noteNumber(note, number)}
            />
          </div>
          {note.cover?.type === 'image' && note.cover.unsplash && (
            <p className="image-credit">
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
      </div>
      <div className="public-frame article-layout">
        <aside className="article-aside">
          <div className="article-toc">
            <h2>In this note</h2>
            {onThisPage}
          </div>
          <details className="article-toc-mobile">
            <summary>
              In this note <ChevronDown size={18} aria-hidden="true" />
            </summary>
            {onThisPage}
          </details>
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
                    <a href={source.url}>
                      {source.title} <ArrowUpRight size={15} aria-hidden="true" />
                    </a>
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
                <ResearchArt
                  theme={next.note.theme}
                  cover={next.note.cover}
                  number={noteNumber(next.note, next.number)}
                />
              </div>
              <span>
                <small>Next note, {noteNumber(next.note, next.number)}</small>
                {next.note.title}
              </span>
              <ArrowRight size={22} aria-hidden="true" />
            </Link>
          )}
        </article>
      </div>
    </main>
  );
}
