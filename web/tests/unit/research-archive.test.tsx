// Checks the research index archive's server-rendered markup: ordered results, controls and counts.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ResearchArchive } from '../../src/components/ResearchArchive';

const categories = ['Equity research', 'Accounting', 'Equity research', 'Valuation', 'Banking'];

function entries(count: number) {
  return Array.from({ length: count }, (_, index) => {
    const number = String(index + 1).padStart(2, '0');
    return {
      id: `note-${number}`,
      slug: `note-${number}`,
      title: `Note ${number}`,
      category: categories[index % categories.length],
      searchableText: `note ${number}`,
      number,
      label: 'Example',
      card: <article className="research-card">Card {number}</article>,
    };
  });
}

describe('research archive', () => {
  it('renders the cards as an ordered list with one chip per distinct category', () => {
    const html = renderToStaticMarkup(<ResearchArchive entries={entries(5)} />);
    expect(html).toContain('<ol class="research-grid">');
    expect(html).not.toContain('<ul');
    const chips = [...html.matchAll(/class="archive-chip"[^>]*>([^<]+)</g)].map((m) => m[1]);
    expect(chips).toEqual(['All', 'Equity research', 'Accounting', 'Valuation', 'Banking']);
    expect(html).toMatch(/aria-pressed="true"[^>]*>All</);
  });

  it('starts in the card view with the Cards toggle pressed', () => {
    const html = renderToStaticMarkup(<ResearchArchive entries={entries(2)} />);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Cards</);
    expect(html).toMatch(/aria-pressed="false"[^>]*>List</);
  });

  it('labels the search field and keeps browser autofill out of it', () => {
    const html = renderToStaticMarkup(<ResearchArchive entries={entries(2)} />);
    expect(html).toContain('<span>Search notes</span><input');
    expect(html).toContain('type="search"');
    // React writes the camel-cased name; HTML attribute names are case-insensitive.
    expect(html).toMatch(/autocomplete="off"/i);
  });

  it('marks results past the phone limit and offers to show them all', () => {
    const html = renderToStaticMarkup(<ResearchArchive entries={entries(9)} />);
    expect(html).toContain('Showing 9 notes');
    expect(html).toContain('Showing 4 of 9 notes');
    expect(html.match(/class="archive-overflow"/g)).toHaveLength(5);
    expect(html).toContain('id="archive-more-start"');
    expect(html).toContain('Show all 9 notes');
  });

  it('shows no phone limit or reveal button within four notes', () => {
    const html = renderToStaticMarkup(<ResearchArchive entries={entries(4)} />);
    expect(html).toContain('Showing 4 notes');
    expect(html).not.toContain('archive-overflow');
    expect(html).not.toContain('archive-reveal');
  });

  it('uses the singular for a single note', () => {
    const html = renderToStaticMarkup(<ResearchArchive entries={entries(1)} />);
    expect(html).toContain('Showing 1 note<');
  });
});
