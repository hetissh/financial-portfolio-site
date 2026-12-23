// Checks the overview research table's server markup: rows, home-page ticks, cap and phone collapse.
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { OrganizerNote } from '../../src/components/admin/OrganizerRow';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => undefined }) }));
const { ResearchOrganizer } = await import('../../src/components/admin/ResearchOrganizer');

const note = (index: number, featuredOrder?: number): OrganizerNote => ({
  id: `note-${index}`,
  slug: `note-${index}`,
  title: `Note ${index}`,
  category: 'Valuation',
  status: index === 2 ? 'draft' : 'sample',
  cover: { type: 'scene', scene: 'books' },
  featuredOrder,
});
const render = (notes: OrganizerNote[]) =>
  renderToStaticMarkup(<ResearchOrganizer notes={notes} version={'a'.repeat(64)} />);
const rows = (html: string) => html.match(/<li [^>]*data-note-id=/g) ?? [];

describe('overview research table', () => {
  it('renders each row with the title link first, then status, tick and actions', () => {
    const html = render([note(1, 0), note(2), note(3)]);
    expect(rows(html)).toHaveLength(3);
    const first = html.slice(html.indexOf('data-note-id="note-1"'), html.indexOf('</li>'));
    // The first link is the title (no aria-label), before Edit and Preview. Outside the app,
    // next/link does not apply the trailing-slash setting, so the slash is optional here.
    expect(first.match(/<a [^>]*>[^<]*/)?.[0]).toMatch(
      /href="\/admin\/research\/note-1\/?">Note 1$/,
    );
    expect(first).toContain('aria-label="Reorder Note 1"');
    expect(first).toMatch(/aria-describedby="organizer-help organizer-keys"/);
    expect(first).toContain('Example');
    expect(first).toMatch(/<input type="checkbox"[^>]*checked=""/);
    expect(first).toContain('On home page<span');
    expect(first).toContain('aria-label="Edit Note 1"');
    expect(first).toContain('aria-label="Preview Note 1"');
    expect(html).toContain('>Draft<');
  });
  it('explains a full home page and points the unticked boxes at the explanation', () => {
    const html = render([note(1, 0), note(2, 1), note(3, 2), note(4)]);
    expect(html).toContain('id="home-limit"');
    expect(html).toContain('the most it shows. Untick one to choose another.');
    const fourth = html.slice(html.indexOf('data-note-id="note-4"'));
    expect(fourth).toMatch(/<input type="checkbox" disabled=""[^>]*aria-describedby="home-limit"/);
    expect(render([note(1, 0), note(2)])).not.toContain('id="home-limit"');
  });
  it('accepts more than three ticked notes and says how to fix them', () => {
    const html = render([note(1, 0), note(2, 1), note(3, 2), note(4, 3)]);
    expect(rows(html)).toHaveLength(4);
    expect(html).toMatch(/id="home-limit" data-tone="error"/);
    expect(html).toContain('4 notes are ticked');
  });
  it('offers Show all only for more than five notes, and no save buttons while nothing changed', () => {
    const many = [1, 2, 3, 4, 5, 6].map((index) => note(index));
    const html = render(many);
    expect(html).toContain('Show all 6 notes');
    expect(html).toMatch(/aria-expanded="false" aria-controls="research-order"/);
    expect(render(many.slice(0, 5))).not.toContain('Show all');
    expect(html).not.toContain('Save order');
    expect(html).toMatch(/role="status"[^>]*>Saved order</);
  });
});
