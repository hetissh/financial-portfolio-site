// Adds keyboard dismissal and closes the native menu after a navigation choice.
'use client';

import type { ReactNode } from 'react';

export function MobileNavigation({ children }: { children: ReactNode }) {
  return (
    <details
      className="mobile-nav"
      onClick={(event) => {
        if ((event.target as Element).closest('a')) event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return;
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }}
    >
      <summary>
        {/* The design's own three-bar glyph: 14px bars 4px apart, tighter than lucide's Menu. */}
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <path
            d="M3 6H17M3 10H17M3 14H17"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
        <span className="sr-only">Menu</span>
      </summary>
      {children}
    </details>
  );
}
