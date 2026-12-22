// Wraps an article workbook with its Expand and Download workbook actions.
'use client';
import { useState, type ReactNode } from 'react';

/**
 * Expand widens the whole reading column to the layout width (the CSS reads `data-wide`
 * through :has()), as in the design. It is hidden on narrow screens, where the column is
 * already full width, and without JavaScript, where it could not do anything.
 */
export function WorkbookPanel({
  downloadHref,
  children,
}: {
  downloadHref: string;
  children: ReactNode;
}) {
  const [wide, setWide] = useState(false);
  return (
    <div className="workbook" data-wide={wide}>
      {children}
      <div className="workbook-actions">
        <button
          type="button"
          className="button-secondary workbook-expand"
          onClick={() => setWide((value) => !value)}
        >
          {wide ? 'Back to reading width' : 'Expand'}
        </button>
        <a className="button-primary" href={downloadHref} download>
          Download workbook
        </a>
      </div>
    </div>
  );
}
