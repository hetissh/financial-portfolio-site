// Adds dismissal to the native phone menu: Escape, a navigation choice, an outside press, or focus leaving it.
'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Wraps the shared navigation in a native <details> disclosure so the menu still opens without
 * JavaScript. Once hydrated, it closes like other popover menus: Escape (focus returns to the
 * toggle), choosing a link, pressing anywhere outside it, or tabbing past its last link, so the
 * open panel never stays over the page content the reader has moved on to.
 */
export function MobileNavigation({
  children,
  label = 'Menu',
}: {
  children: ReactNode;
  /** Screen-reader name of the toggle, e.g. 'Admin menu', so it is told apart from the site menu. */
  label?: string;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // pointerdown, not click: the menu closes before the press lands, as native menus do.
    const closeOutside = (event: PointerEvent) => {
      const details = menu.current;
      if (details?.open && !details.contains(event.target as Node)) details.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);
  return (
    <details
      ref={menu}
      className="mobile-nav"
      onClick={(event) => {
        if ((event.target as Element).closest('a')) event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return;
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }}
      onBlur={(event) => {
        // React's onBlur bubbles like focusout. A null relatedTarget means focus left the window
        // or went to a non-focusable spot (an outside press, handled above), so only a move to
        // another focusable element outside the menu closes it here.
        const next = event.relatedTarget;
        if (event.currentTarget.open && next && !event.currentTarget.contains(next)) {
          event.currentTarget.open = false;
        }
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
        <span className="sr-only">{label}</span>
      </summary>
      {children}
    </details>
  );
}
