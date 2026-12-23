// Checks the ticket picker, the note wall's geometry and the reading-time estimate.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SelectedResearch, type TicketEntry } from '../../src/components/SelectedResearch';
import { ResearchWall, wallAngle, wallCopies } from '../../src/components/ResearchWall';
import { readingMinutes } from '../../src/lib/reading-time';
import { entryLabel } from '../../src/lib/research-order';

const entry = (id: string, category: string, featured = false): TicketEntry => ({
  id,
  category,
  featured,
  ticket: <article>{id}</article>,
});

describe('selected research tickets', () => {
  it('starts with the featured notes and says how many exist', () => {
    const html = renderToStaticMarkup(
      <SelectedResearch
        entries={[entry('a', 'Banking'), entry('b', 'Valuation', true)]}
        counts={[
          ['Banking', 5],
          ['Valuation', 1],
        ]}
        total={6}
      />,
    );
    expect(html).toContain('Showing 1 of 6 notes');
    expect(html).toContain('<article>b</article>');
    expect(html).not.toContain('<article>a</article>');
    expect(html.match(/class="topic-chip"/g)).toHaveLength(3);
  });

  it('leaves the topic buttons out when there is only one topic', () => {
    const html = renderToStaticMarkup(
      <SelectedResearch
        entries={[entry('a', 'Showcase', true)]}
        counts={[['Showcase', 1]]}
        total={1}
      />,
    );
    expect(html).not.toContain('topic-chip');
    expect(html).toContain('Showing 1 of 1 note');
  });
});

describe('research wall', () => {
  it('repeats a short list until the loop has no gap, and leaves a single note still', () => {
    expect([1, 2, 3, 4, 9, 40].map(wallCopies)).toEqual([1, 5, 3, 3, 1, 1]);
    expect(wallAngle(0, 1, 0)).toBe(0);
  });

  it('wraps a full wall so a card leaving one side returns on the other', () => {
    expect(wallAngle(4, 9, 0)).toBe(0);
    expect(wallAngle(0, 9, 12)).toBe(-48);
    // A whole turn of the loop puts every card back where it started.
    expect(wallAngle(2, 9, 9 * 12)).toBe(wallAngle(2, 9, 0));
  });

  it('exposes each note once, however often it is repeated', () => {
    const notes = ['one', 'two', 'three'].map((id) => ({
      id,
      slug: id,
      title: id,
      category: 'Banking',
      entry: 'Entry 001',
      art: null,
    }));
    const html = renderToStaticMarkup(<ResearchWall notes={notes} />);
    expect(html.match(/class="wall-card"/g)).toHaveLength(9);
    expect(html.match(/class="wall-card" aria-hidden="true"/g)).toHaveLength(6);
    expect(html.match(/tabindex="-1"/g)).toHaveLength(6);
    expect(html).not.toContain('<button');
  });
});

describe('note labels', () => {
  it('counts rich text instead of the paragraphs it replaces', () => {
    const words = (count: number) => Array(count).fill('word').join(' ');
    const rich = {
      version: 1 as const,
      doc: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: words(600) }] }],
      },
    };
    const section = { heading: 'Heading', paragraphs: [words(5000)] };
    expect(readingMinutes({ question: 'Why?', sections: [{ ...section, body: rich }] })).toBe(3);
    expect(readingMinutes({ question: 'Why?', sections: [section] })).toBe(25);
    expect(readingMinutes({ question: 'Why?', sections: [] })).toBe(1);
  });

  it('pads entry numbers to three digits', () => {
    expect(entryLabel('03')).toBe('Entry 003');
    expect(entryLabel('1204')).toBe('Entry 1204');
  });
});
