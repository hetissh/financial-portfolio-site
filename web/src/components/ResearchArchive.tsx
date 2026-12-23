// Filters the public notebook while preserving server-rendered cards and their numbering.
'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { flipPositions, playFlip } from '@/lib/motion';
import { entryLabel } from '@/lib/research-order';
import { TiltGroup } from './PointerDepth';

type ArchiveEntry = {
  id: string;
  slug: string;
  title: string;
  category: string;
  searchableText: string;
  number: string;
  label: string;
  card: ReactNode;
};

const mobileLimit = 4;

export function ResearchArchive({ entries }: { entries: ArchiveEntry[] }) {
  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<'cards' | 'list'>('cards');
  const [expanded, setExpanded] = useState(false);
  const results = useRef<HTMLDivElement>(null);
  const before = useRef<ReturnType<typeof flipPositions> | null>(null);
  // Notes glide to their new places after a filter, search or view change.
  const change = (update: () => void) => {
    before.current = flipPositions(results.current);
    update();
  };
  useLayoutEffect(() => {
    if (!before.current) return;
    playFlip(results.current, before.current);
    before.current = null;
  });
  const categories = [...new Set(entries.map((entry) => entry.category))];
  const words = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = entries.filter(
    (entry) =>
      (!category || entry.category === category) &&
      words.every((word) => entry.searchableText.includes(word)),
  );
  const hasMore = !expanded && matches.length > mobileLimit;
  const count = `${matches.length} ${matches.length === 1 ? 'note' : 'notes'}`;

  function reveal() {
    setExpanded(true);
    // The button disappears after reveal, so hand keyboard focus to the next result.
    requestAnimationFrame(() =>
      document.getElementById('archive-more-start')?.querySelector('a')?.focus(),
    );
  }

  return (
    <>
      <div className="archive-tools">
        <div className="public-wide archive-toolbar">
          <div className="archive-filters" role="group" aria-label="Filter by category">
            {[null, ...categories].map((option) => (
              <button
                key={option === null ? 'all' : `category:${option}`}
                className="archive-chip"
                type="button"
                aria-pressed={category === option}
                onClick={() =>
                  change(() => {
                    setCategory(option);
                    setExpanded(false);
                  })
                }
              >
                {option ?? 'All'}
              </button>
            ))}
          </div>
          <div className="archive-options">
            <label className="archive-search">
              <span>Search notes</span>
              <input
                ref={searchInput}
                type="search"
                name="q"
                autoComplete="off"
                value={search}
                onChange={(event) =>
                  change(() => {
                    setSearch(event.target.value);
                    setExpanded(false);
                  })
                }
              />
            </label>
            <div className="archive-views" role="group" aria-label="Research view">
              <button
                type="button"
                aria-pressed={view === 'cards'}
                onClick={() => change(() => setView('cards'))}
              >
                Cards
              </button>
              <button
                type="button"
                aria-pressed={view === 'list'}
                onClick={() => change(() => setView('list'))}
              >
                List
              </button>
            </div>
          </div>
        </div>
      </div>
      <TiltGroup>
        <div ref={results} className="public-wide archive-results">
          <p className="archive-count data-label" role="status">
            <span className={hasMore ? 'archive-desktop-count' : undefined}>Showing {count}</span>
            {hasMore && (
              <span className="archive-mobile-count">
                Showing {mobileLimit} of {count}
              </span>
            )}
            {category && ` in ${category}`}
            {search.trim() && ` for “${search.trim()}”`}
          </p>
          {matches.length ? (
            // An ordered list: notebook order is meaningful, as on the design's list view.
            <ol className={view === 'cards' ? 'research-grid' : 'research-list'}>
              {matches.map((entry, index) => (
                <li
                  key={entry.id}
                  data-flip={entry.id}
                  id={index === mobileLimit ? 'archive-more-start' : undefined}
                  className={hasMore && index >= mobileLimit ? 'archive-overflow' : undefined}
                >
                  {view === 'cards' ? (
                    entry.card
                  ) : (
                    <Link className="archive-row" href={`/research/${entry.slug}/`}>
                      <span className="data-label">{entryLabel(entry.number)}</span>
                      <span className="archive-row-title">
                        <Highlighted text={entry.title} words={words} />
                      </span>
                      <span>{entry.category}</span>
                      <span>{entry.label}</span>
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <div className="empty-state">
              <h2>No notes match that search</h2>
              <button
                className="button-secondary"
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategory(null);
                  searchInput.current?.focus();
                }}
              >
                Clear search and filters
              </button>
            </div>
          )}
          {hasMore && (
            <button className="button-secondary archive-reveal" type="button" onClick={reveal}>
              Show all {count}
            </button>
          )}
        </div>
      </TiltGroup>
    </>
  );
}

/** Marks the searched words inside a title; the text itself is unchanged for screen readers. */
function Highlighted({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return text;
  // Words are matched literally, so a search such as "a+b" cannot break the pattern.
  const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return text
    .split(new RegExp(`(${pattern})`, 'gi'))
    .map((part, index) => (index % 2 ? <mark key={index}>{part}</mark> : part));
}
