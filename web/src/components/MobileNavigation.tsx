// Adds keyboard dismissal and closes the native menu after a navigation choice.
'use client';

import { Menu } from 'lucide-react';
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
        <Menu size={18} aria-hidden="true" />
        <span className="sr-only">Menu</span>
      </summary>
      {children}
    </details>
  );
}
