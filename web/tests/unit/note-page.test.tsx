// Checks the note page's date format, contents highlight and workbook window presentation.
import { describe, expect, it } from 'vitest';
import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server';
import { formatNoteDate } from '../../src/lib/content';
import {
  cellTone,
  firstFormulaCell,
  sheetLayout,
  tabIndexForKey,
} from '../../src/lib/workbook-view';
import {
  ArticleContents,
  activeSectionId,
  keepsPin,
  sectionFromHash,
} from '../../src/components/ArticleContents';
import { ResearchArticle } from '../../src/components/ResearchArticle';
import { researchSchema } from '../../src/lib/content-schema';
import fixture from '../fixtures/research-note.json' with { type: 'json' };
import { WorkbookViewer } from '../../src/components/WorkbookViewer';
import type { WorkbookPreview } from '../../src/lib/workbook-preview';

const cells = (...values: (string | [string, string])[]) =>
  values.map((value) =>
    typeof value === 'string' ? { value } : { value: value[0], formula: value[1] },
  );

const preview: WorkbookPreview = {
  sheets: [
    {
      name: 'DCF',
      rows: [
        cells('Year', 'Free cash flow', 'Present value'),
        cells('1', '92.0', ['82.2', 'B2*C2']),
        cells('2', '106.0', '84.5'),
        cells(' total ', '', ['166.7', 'SUM(C2:C3)']),
      ],
      rowCount: 4,
      columnCount: 3,
      truncated: false,
    },
    {
      name: 'Sensitivity',
      rows: [cells('Rate', '11%', '13%'), cells('Change', '+2.9%', '-2.7%')],
      rowCount: 2,
      columnCount: 3,
      truncated: true,
    },
  ],
  sheetsTruncated: false,
};

describe('note dates', () => {
  it('prints day, short month and year in that order', () => {
    expect(formatNoteDate('2026-03-12')).toBe('12 Mar 2026');
    expect(formatNoteDate('2026-09-02')).toBe('2 Sep 2026');
  });
});

describe('opening line', () => {
  // The attachments block is an async Server Component, so the page is streamed to the end.
  const markup = async (question?: string) => {
    const stream = await renderToReadableStream(
      <ResearchArticle
        note={researchSchema.parse({ ...fixture, question, attachments: [] })}
        back={{ href: '/research/', label: 'All research' }}
      />,
    );
    await stream.allReady;
    return new Response(stream).text();
  };
  it('is set large when saved and left out when empty or absent', async () => {
    expect(await markup('Rates are a price.')).toContain('<p>Rates are a price.</p>');
    expect(await markup('  ')).not.toContain('article-question');
    expect(await markup(undefined)).not.toContain('article-question');
  });
});

describe('contents highlight', () => {
  const items = [
    { id: 'question', label: 'The question' },
    { id: 'section-1', label: 'One' },
    { id: 'sources', label: 'Sources' },
  ];

  it('marks the last section whose top has passed 30% of the viewport', () => {
    expect(activeSectionId(items, [400, 900, 1600], 1000, false)).toBe('question');
    expect(activeSectionId(items, [-600, 250, 900], 1000, false)).toBe('section-1');
    expect(activeSectionId(items, [-600, 301, 900], 1000, false)).toBe('question');
  });

  it('marks the last section at the bottom of the page and ignores missing sections', () => {
    expect(activeSectionId(items, [-900, -400, 700], 1000, true)).toBe('sources');
    expect(activeSectionId(items, [-900, Number.NaN, 700], 1000, false)).toBe('question');
    expect(activeSectionId([], [], 1000, false)).toBeUndefined();
  });

  it('keeps a followed link current only until the reader scrolls away from where it landed', () => {
    // Landed at 1800 with the section's top at 228 in a 900px viewport.
    expect(keepsPin(228, 900, 1800, 1800)).toBe(true);
    expect(keepsPin(234, 900, 1794, 1800)).toBe(true);
    // Scrolling back up 600px hands the highlight back to the reading line.
    expect(keepsPin(828, 900, 1200, 1800)).toBe(false);
    expect(activeSectionId(items, [-75, 300, 828], 900, false)).toBe('question');
    expect(activeSectionId(items, [-675, 82, 828], 900, false)).toBe('section-1');
    // A section that has left the screen or is missing is never pinned.
    expect(keepsPin(-200, 900, 1800, 1800)).toBe(false);
    expect(keepsPin(undefined, 900, 1800, 1800)).toBe(false);
  });

  it('follows only hashes that name a section, and ignores malformed ones without throwing', () => {
    const ids = new Set(items.map((item) => item.id));
    expect(sectionFromHash('#section-1', ids)).toBe('section-1');
    expect(sectionFromHash('section-1', ids)).toBe('section-1');
    expect(sectionFromHash('#unknown', ids)).toBeUndefined();
    expect(sectionFromHash('', ids)).toBeUndefined();
    // A cut-off percent escape from a shared link makes decodeURIComponent throw.
    expect(() => sectionFromHash('#%E0%A4%A', ids)).not.toThrow();
    expect(sectionFromHash('#%E0%A4%A', ids)).toBeUndefined();
    expect(sectionFromHash('#caf%C3%A9', new Set(['café']))).toBe('café');
  });

  it('server-renders the first entry as current in both the sticky list and the phone disclosure', () => {
    const html = renderToStaticMarkup(<ArticleContents items={items} />);
    expect(html.match(/aria-current="location"/g)).toHaveLength(2);
    expect(html).toContain('<a href="#question" aria-current="location">The question</a>');
    expect(html).toContain('<details class="article-toc-mobile">');
    expect(html).toContain('class="toc-sign" aria-hidden="true"');
  });
});

describe('workbook presentation', () => {
  it('treats the first row as headings and a closing Total row as the total', () => {
    const layout = sheetLayout(preview.sheets[0].rows);
    expect(layout.header?.map((cell) => cell.value)).toEqual([
      'Year',
      'Free cash flow',
      'Present value',
    ]);
    expect(layout.body).toHaveLength(3);
    expect(layout.totalIndex).toBe(2);
    expect(sheetLayout(preview.sheets[1].rows).totalIndex).toBeNull();
    expect(sheetLayout([])).toEqual({ header: null, body: [], totalIndex: null });
  });

  it('colours only signed figures', () => {
    expect(cellTone('+2.9%')).toBe('gain');
    expect(cellTone('-2.7%')).toBe('loss');
    expect(cellTone('\u22121.5')).toBe('loss');
    expect(cellTone('-')).toBeUndefined();
    expect(cellTone('0.0%')).toBeUndefined();
  });

  it('starts the formula bar on the first formula, reading row by row', () => {
    expect(firstFormulaCell(preview.sheets[0].rows)).toEqual({ row: 1, column: 2 });
    expect(firstFormulaCell(preview.sheets[1].rows)).toBeNull();
  });

  it('moves between sheet tabs with arrows (wrapping), Home and End', () => {
    expect(tabIndexForKey('ArrowRight', 2, 3)).toBe(0);
    expect(tabIndexForKey('ArrowLeft', 0, 3)).toBe(2);
    expect(tabIndexForKey('Home', 2, 3)).toBe(0);
    expect(tabIndexForKey('End', 0, 3)).toBe(2);
    expect(tabIndexForKey('Enter', 0, 3)).toBeNull();
  });

  it('renders the window with tabs, a formula bar and a real table', () => {
    const html = renderToStaticMarkup(
      <WorkbookViewer preview={preview} label="Model" filename="model.xlsx" />,
    );
    expect(html).toContain('class="workbook-filename" title="model.xlsx">model.xlsx</span>');
    expect(html).toContain('role="tablist" aria-label="Model sheets"');
    expect(html.match(/role="tab"/g)).toHaveLength(2);
    expect(html).toMatch(/aria-selected="true"[^>]*tabindex="0"[^>]*>DCF</);
    expect(html).toMatch(/aria-selected="false"[^>]*tabindex="-1"[^>]*>Sensitivity</);
    expect(html).toContain('>=B2*C2</span>');
    expect(html).toContain('<th scope="col">Free cash flow</th>');
    expect(html).toContain('<tr class="is-total">');
    expect(html).toContain('(formula =SUM(C2:C3))');
    expect(html).not.toContain('Preview shows the first 200 rows');
  });

  it('falls back to the label when the stored file name is missing', () => {
    const html = renderToStaticMarkup(<WorkbookViewer preview={preview} label="Model" />);
    expect(html).toContain('class="workbook-filename" title="Model">Model</span>');
  });
});
