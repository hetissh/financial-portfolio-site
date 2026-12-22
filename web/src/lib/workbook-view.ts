// Derives the workbook window's presentation (header, total row, figure tones, formula) from preview cells.
import type { WorkbookPreview } from './workbook-preview';

export type SheetPreview = WorkbookPreview['sheets'][number];
export type SheetCell = SheetPreview['rows'][number][number];
export type CellPosition = { row: number; column: number };

/**
 * Splits a sheet into the header row and body rows, and marks a closing total row.
 * The preview has no styling information, so this is a heuristic: the first row is
 * treated as column headings, and the last body row is a total only when its first
 * cell reads exactly "Total". Workbooks with title rows will style the title as the
 * header, which still reads correctly.
 */
export function sheetLayout(rows: SheetCell[][]) {
  const [header, ...body] = rows;
  const last = body.at(-1);
  const total = last !== undefined && /^total$/i.test(last[0]?.value.trim() ?? '');
  return { header: header ?? null, body, totalIndex: total ? body.length - 1 : null };
}

/** Signed figures are coloured: a leading "+" is a gain, a leading minus before a digit a loss. */
export function cellTone(value: string): 'gain' | 'loss' | undefined {
  const text = value.trim();
  if (text.startsWith('+')) return 'gain';
  if (/^[-\u2212]\d/.test(text)) return 'loss';
  return undefined;
}

/** The formula bar starts on the first formula, reading row by row, or stays empty. */
export function firstFormulaCell(rows: SheetCell[][]): CellPosition | null {
  for (const [row, cells] of rows.entries()) {
    const column = cells.findIndex((cell) => Boolean(cell.formula));
    if (column >= 0) return { row, column };
  }
  return null;
}

/**
 * Arrow, Home and End keys for the sheet tabs (WAI-ARIA tabs pattern with automatic
 * activation). Arrows wrap around; any other key returns null so it is not handled.
 */
export function tabIndexForKey(key: string, current: number, count: number): number | null {
  if (count < 1) return null;
  if (key === 'ArrowRight') return (current + 1) % count;
  if (key === 'ArrowLeft') return (current - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
