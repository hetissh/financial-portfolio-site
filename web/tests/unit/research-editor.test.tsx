// Checks the research editor head: save-button names, the saved-status pill and collapsed sections.
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import fixture from '../fixtures/research-note.json' with { type: 'json' };

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin/research/note-01/',
}));

const { researchSchema } = await import('../../src/lib/content-schema');
const { draftToResearch, researchToDraft } = await import('../../src/lib/admin/form');
const { ResearchEditor, primaryAction } = await import('../../src/components/admin/ResearchEditor');

const note = researchSchema.parse(fixture);

describe('primaryAction', () => {
  it('publishes drafts and new notes, and says so', () => {
    expect(primaryAction('draft', 'draft')).toEqual({ status: 'published', label: 'Publish' });
    expect(primaryAction('published', 'draft')).toEqual({
      status: 'published',
      label: 'Publish',
    });
  });

  it('names a save of an already published note as publishing changes', () => {
    expect(primaryAction('published', 'published')).toEqual({
      status: 'published',
      label: 'Publish changes',
    });
    // A Draft radio on a live note does not rename the primary: Save draft is the way back.
    expect(primaryAction('draft', 'published').label).toBe('Publish changes');
  });

  it('saves examples as examples instead of publishing them', () => {
    expect(primaryAction('sample', 'published')).toEqual({
      status: 'sample',
      label: 'Save example',
    });
    expect(primaryAction('sample', 'sample').label).toBe('Save example');
  });
});

describe('ResearchEditor', () => {
  it('starts a new note with Save draft and Publish under a Draft pill', () => {
    const html = renderToStaticMarkup(<ResearchEditor number={4} />);
    expect(html).toContain('New research note');
    expect(html).toMatch(/>Save draft<\/button>/);
    expect(html).toMatch(/>Publish<\/button>/);
    expect(html).not.toContain('Create note');
    expect(html).toContain('Not saved yet');
    // Without a saved record there is nothing to preview or remove.
    expect(html).not.toContain('Remove note');
    expect(html).not.toContain('/preview/');
  });

  it('shows the saved status, preview and removal for an existing note', () => {
    const record = { ...note, status: 'sample' as const };
    const html = renderToStaticMarkup(
      <ResearchEditor record={record} number={2} file={`${record.slug}.json`} />,
    );
    expect(html).toMatch(/>Save example<\/button>/);
    expect(html).toContain('>Example</span>');
    expect(html).toContain(`Saved as ${record.slug}.json`);
    // Outside the app, Link drops the trailing slash that next.config adds back.
    expect(html).toContain(`/admin/research/${record.id}/preview`);
    expect(html).toContain('Remove note');
  });

  it('holds back a new home-page tick when three notes are already ticked', () => {
    const html = renderToStaticMarkup(
      <ResearchEditor record={{ ...note, featuredOrder: undefined }} otherHomeNotes={3} />,
    );
    expect(html).toMatch(/<input id="field-featuredOrder" type="checkbox" disabled=""/);
    expect(html).toContain('Three notes are already on the home page.');
  });

  it('keeps an over-limit tick editable and says only three are shown', () => {
    const html = renderToStaticMarkup(
      <ResearchEditor record={{ ...note, featuredOrder: 0 }} otherHomeNotes={3} />,
    );
    expect(html).not.toMatch(/<input id="field-featuredOrder" type="checkbox"[^>]*disabled/);
    expect(html).toContain('More than three notes are ticked');
  });

  it('shows LinkedIn fields only when it is on, and keeps the saved choice', () => {
    const record = { ...note, linkedin: { caption: 'My caption' } };
    expect(renderToStaticMarkup(<ResearchEditor record={record} />)).not.toContain('LinkedIn');
    const post = { noteId: note.id, title: note.title, state: 'none' as const, url: null };
    const html = renderToStaticMarkup(
      <ResearchEditor record={record} linkedinPost={{ ...post, message: 'Not posted yet.' }} />,
    );
    expect(html).toContain('My caption');
    expect(html).toContain('Try again');
    expect(draftToResearch(researchToDraft(record)).linkedin).toEqual(record.linkedin);
    expect(draftToResearch(researchToDraft(note)).linkedin).toBeUndefined();
  });

  it('labels each source row uniquely behind the board’s short Title and URL labels', () => {
    const record = {
      ...note,
      sources: [
        { title: 'First', url: 'https://example.com/a' },
        { title: 'Second', url: 'https://example.com/b' },
      ],
    };
    const html = renderToStaticMarkup(<ResearchEditor record={record} />);
    for (const n of [1, 2]) {
      // Class names are hashed by CSS modules, so match the hidden prefix by its text.
      expect(html).toMatch(new RegExp(`srOnly[^"]*">Source ${n} </span>Title</label>`));
      expect(html).toMatch(new RegExp(`srOnly[^"]*">Source ${n} </span>URL</label>`));
    }
  });

  it('opens the first section and keeps the others mounted but hidden', () => {
    const record = {
      ...note,
      sections: [0, 1, 2].map((index) => ({ ...note.sections[0], heading: `Part ${index + 1}` })),
    };
    const html = renderToStaticMarkup(<ResearchEditor record={record} number={2} />);
    expect(html).toContain('Section 1 of 3');
    expect(html.match(/aria-expanded="true" aria-controls="[^"]*-section-body-0"/)).not.toBeNull();
    expect(html.match(/aria-expanded="false" aria-controls="[^"]*-section-body-1"/)).not.toBeNull();
    // Collapsed bodies stay in the DOM, so error-summary links keep their targets.
    expect(html).toContain('id="field-sections-2-heading"');
    expect(html.match(/-section-body-\d+" class="[^"]*" hidden=""/g)).toHaveLength(2);
    // A collapsed row names its section so the author can find it without opening it.
    expect(html).toContain('Part 2');
  });
});
