// Filters the public notebook while preserving server-rendered cards and their numbering.
'use client';

import { useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';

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
      <div className="public-section archive-tools">
        <div className="public-frame archive-toolbar">
          <div className="archive-filters" role="group" aria-label="Filter by category">
            {[null, ...categories].map((option) => (
              <button
                key={option === null ? 'all' : `category:${option}`}
                className="archive-chip"
                type="button"
                aria-pressed={category === option}
                onClick={() => {
                  setCategory(option);
                  setExpanded(false);
                }}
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
                onChange={(event) => {
                  setSearch(event.target.value);
                  setExpanded(false);
                }}
              />
            </label>
            <div className="archive-views" role="group" aria-label="Research view">
              <button
                type="button"
                aria-pressed={view === 'cards'}
                onClick={() => setView('cards')}
              >
                Cards
              </button>
              <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>
                List
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="public-section">
        <div className="public-frame archive-results">
          <p className="archive-count" role="status">
            <span className={hasMore ? 'archive-desktop-count' : undefined}>Showing {count}</span>
            {hasMore && (
              <span className="archive-mobile-count">
                Showing {mobileLimit} of {count}
              </span>
            )}
            {category && ` in ${category}`}
          </p>
          {matches.length ? (
            // An ordered list: notebook order is meaningful, as on the design's list view.
            <ol className={view === 'cards' ? 'research-grid' : 'research-list'}>
              {matches.map((entry, index) => (
                <li
                  key={entry.id}
                  id={index === mobileLimit ? 'archive-more-start' : undefined}
                  className={hasMore && index >= mobileLimit ? 'archive-overflow' : undefined}
                >
                  {view === 'cards' ? (
                    entry.card
                  ) : (
                    <Link className="archive-row" href={`/research/${entry.slug}/`}>
                      <span>{entry.number}</span>
                      <span className="archive-row-title">{entry.title}</span>
                      <span>{entry.category}</span>
                      <span>{entry.label}</span>
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <div className="empty-state">
              <h2>No matching notes</h2>
              <p>Try another search or category.</p>
              <button
                className="button-secondary"
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategory(null);
                  searchInput.current?.focus();
                }}
              >
                Clear filters
              </button>
            </div>
          )}
          {hasMore && (
            <button className="button-secondary archive-reveal" type="button" onClick={reveal}>
              Show all {count}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
