// Lists the selected research: a grid on wide screens and a swipe rail on phones.
'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * The phone rail has no arrow buttons (as on the boards): touch users swipe, pointer users
 * scroll, and keyboard focus scrolls the focused card fully into view. `data-ready` marks
 * hydration, after which that focus handling is active.
 */
export function ResearchRail({ children, count }: { children: ReactNode; count: number }) {
  const rail = useRef<HTMLUListElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="rail-shell">
      <ul
        ref={rail}
        id="research-rail"
        className="research-rail"
        data-count={Math.min(count, 4)}
        data-ready={ready ? '' : undefined}
        aria-label="Selected research"
        onFocusCapture={(event) => {
          const element = rail.current;
          const item = (event.target as HTMLElement).closest('li');
          if (!element || !item) return;
          const box = item.getBoundingClientRect();
          const viewport = element.getBoundingClientRect();
          // Scroll snapping can leave a focused card half outside the rail; align it instead.
          if (box.left < viewport.left || box.right > viewport.right) {
            element.scrollTo({
              left:
                element.scrollLeft +
                box.left -
                viewport.left -
                parseFloat(getComputedStyle(element).paddingLeft),
              behavior: 'instant',
            });
          }
        }}
      >
        {children}
      </ul>
    </div>
  );
}
