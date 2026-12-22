// Displays a bounded workbook preview as a spreadsheet window without executing formulas.
'use client';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import type { WorkbookPreview } from '@/lib/workbook-preview';
import {
  cellTone,
  firstFormulaCell,
  sheetLayout,
  tabIndexForKey,
  type CellPosition,
  type SheetCell,
} from '@/lib/workbook-view';

/** The window's file bar: three decorative dots and the file name. */
export function WorkbookTitleBar({ name }: { name: string }) {
  return (
    <div className="workbook-titlebar">
      <span className="window-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span className="workbook-filename" title={name}>
        {name}
      </span>
    </div>
  );
}

/**
 * One sheet is shown at a time behind roving-tabindex sheet tabs. Clicking a cell shows its
 * formula in the fx bar; formulas are also in each cell's title and screen-reader text, so
 * they stay available without a pointer. The first row is styled as headings and a closing
 * "Total" row is highlighted (see sheetLayout). Without JavaScript the first sheet still reads.
 */
export function WorkbookViewer({
  preview,
  label,
  filename,
}: {
  preview: WorkbookPreview;
  label: string;
  /** Stored upload name for the title bar; the attachment label stands in when absent. */
  filename?: string;
}) {
  const id = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const [selected, setSelected] = useState(0);
  const sheet = preview.sheets[selected] ?? preview.sheets[0];
  const [picked, setPicked] = useState<CellPosition | null>(null);
  const active = picked ?? firstFormulaCell(sheet.rows);
  const formula = active ? sheet.rows[active.row]?.[active.column]?.formula : undefined;
  const { header, body, totalIndex } = sheetLayout(sheet.rows);

  function select(index: number) {
    setSelected(index);
    setPicked(null);
  }
  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    const next = tabIndexForKey(event.key, selected, preview.sheets.length);
    if (next === null) return;
    event.preventDefault();
    select(next);
    tabs.current[next]?.focus();
  }
  function cell(value: SheetCell, row: number, column: number, total: boolean) {
    const tone = total ? undefined : cellTone(value.value);
    const isPicked = picked?.row === row && picked.column === column;
    const props = {
      className:
        [tone && `is-${tone}`, isPicked && 'is-selected'].filter(Boolean).join(' ') || undefined,
      title: value.formula ? `Formula: =${value.formula}` : undefined,
      onClick: () => setPicked({ row, column }),
    };
    const content = (
      <>
        {value.value || (value.formula ? '—' : '')}
        {value.formula && <span className="sr-only"> (formula ={value.formula})</span>}
      </>
    );
    // Body rows lead with a row heading so screen readers announce it with each figure.
    return column === 0 ? (
      <th key={column} scope="row" {...props}>
        {content}
      </th>
    ) : (
      <td key={column} {...props}>
        {content}
      </td>
    );
  }

  return (
    <>
      <div className="workbook-window">
        <WorkbookTitleBar name={filename || label} />
        <div className="workbook-tabs" role="tablist" aria-label={`${label} sheets`}>
          {preview.sheets.map((item, index) => (
            <button
              key={`${item.name}-${index}`}
              ref={(element) => {
                tabs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${index}`}
              aria-selected={index === selected}
              aria-controls={`${id}-panel`}
              tabIndex={index === selected ? 0 : -1}
              onClick={() => select(index)}
              onKeyDown={onTabKey}
            >
              {item.name}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${selected}`}>
          <div className="workbook-formula" aria-live="polite">
            <em aria-hidden="true">fx</em>
            <span className="sr-only">Formula:</span>
            <span className="workbook-formula-text" title={formula ? `=${formula}` : undefined}>
              {formula ? `=${formula}` : <span className="sr-only">none</span>}
            </span>
          </div>
          <div
            className="workbook-scroll"
            tabIndex={0}
            role="region"
            aria-label={`${label}: ${sheet.name}. Scroll to explore the sheet.`}
          >
            {header ? (
              <table className="workbook-table">
                <caption className="sr-only">{sheet.name}</caption>
                <thead>
                  <tr>
                    {header.map((value, column) => (
                      <th
                        key={column}
                        scope="col"
                        className={
                          picked?.row === 0 && picked.column === column ? 'is-selected' : undefined
                        }
                        title={value.formula ? `Formula: =${value.formula}` : undefined}
                        onClick={() => setPicked({ row: 0, column })}
                      >
                        {value.value}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {body.map((row, index) => (
                    <tr key={index} className={index === totalIndex ? 'is-total' : undefined}>
                      {row.map((value, column) =>
                        cell(value, index + 1, column, index === totalIndex),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="workbook-empty">This sheet is empty.</p>
            )}
          </div>
        </div>
      </div>
      {sheet.truncated && (
        <p className="workbook-note">
          Preview shows the first 200 rows and 30 columns. Download the workbook for the full sheet.
        </p>
      )}
      {preview.sheetsTruncated && <p className="workbook-note">First 12 visible sheets shown.</p>}
    </>
  );
}
