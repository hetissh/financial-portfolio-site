// Renders a note's "In this note" contents and highlights the section being read.
'use client';
import { useEffect, useState, type MouseEvent } from 'react';

export type ContentsItem = { id: string; label: string };

/** Sections count as being read once their top passes this share of the viewport height. */
const READING_LINE = 0.3;

/**
 * Picks the section being read: the last one whose top has reached the reading line, or the
 * last section once the page is scrolled to the bottom (short closing sections never reach
 * the line). `tops` are viewport-relative tops in item order; missing elements are NaN.
 */
export function activeSectionId(
  items: ContentsItem[],
  tops: number[],
  viewportHeight: number,
  atBottom: boolean,
): string | undefined {
  if (!items.length) return undefined;
  if (atBottom) return items.at(-1)!.id;
  let active = items[0].id;
  for (const [index, item] of items.entries())
    if (tops[index] <= viewportHeight * READING_LINE) active = item.id;
  return active;
}

/**
 * The contents section a URL hash points at, or undefined. A malformed shared link (such as a
 * cut-off `#%E0%A4%A`) makes decodeURIComponent throw; it is treated as no target so the
 * highlight keeps working instead of raising a page error.
 */
export function sectionFromHash(hash: string, ids: ReadonlySet<string>): string | undefined {
  let id: string;
  try {
    id = decodeURIComponent(hash.replace(/^#/, ''));
  } catch {
    return undefined;
  }
  return ids.has(id) ? id : undefined;
}

/** Scrolling further than this from where a followed link landed releases its highlight. */
const PIN_SCROLL_TOLERANCE = 8;

/**
 * Whether a followed contents link should stay current: its section is still on screen and
 * the reader has not scrolled away from where the jump landed. Short closing sections never
 * reach the reading line, so the pin is what marks them; scrolling back up hands the
 * highlight to the reading line again.
 */
export function keepsPin(
  top: number | undefined,
  viewportHeight: number,
  scrollY: number,
  pinnedY: number,
): boolean {
  return (
    top !== undefined &&
    top >= -1 &&
    top < viewportHeight &&
    Math.abs(scrollY - pinnedY) <= PIN_SCROLL_TOLERANCE
  );
}

/**
 * The server HTML marks the first entry current, so hydration matches and the design's
 * initial state shows without JavaScript; links work either way. After hydration a
 * rAF-throttled scroll listener and a ResizeObserver keep `aria-current` on the section
 * being read. A followed contents link stays current while its section is on screen and the
 * reader stays where the link landed, even if it is too short to reach the reading line.
 * Phones show the native disclosure instead of the sticky list (CSS switches them); it closes
 * when a link is chosen.
 */
export function ArticleContents({ items }: { items: ContentsItem[] }) {
  const [active, setActive] = useState<string | undefined>(items[0]?.id);

  useEffect(() => {
    let frame = 0;
    let pinned: string | undefined;
    let pinnedY = 0;
    const ids = new Set(items.map((item) => item.id));
    const update = () => {
      frame = 0;
      const height = window.innerHeight;
      if (pinned) {
        const top = document.getElementById(pinned)?.getBoundingClientRect().top;
        if (keepsPin(top, height, window.scrollY, pinnedY)) {
          setActive(pinned);
          return;
        }
        pinned = undefined;
      }
      const tops = items.map(
        (item) => document.getElementById(item.id)?.getBoundingClientRect().top ?? Number.NaN,
      );
      const scroller = document.documentElement;
      const atBottom = window.scrollY + height >= scroller.scrollHeight - 2;
      setActive(activeSectionId(items, tops, height, atBottom));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const followHash = () => {
      const id = sectionFromHash(window.location.hash, ids);
      if (!id) return;
      // The browser has already scrolled to the fragment when hashchange fires.
      pinned = id;
      pinnedY = window.scrollY;
      setActive(id);
    };
    // The first measurement waits a frame so a hash in the URL has been scrolled to.
    // update() resets `frame`, so it must run even if following the hash fails.
    frame = requestAnimationFrame(() => {
      try {
        followHash();
      } finally {
        update();
      }
    });
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('hashchange', followHash);
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('hashchange', followHash);
      observer.disconnect();
    };
  }, [items]);

  const list = (onChoose?: (event: MouseEvent<HTMLAnchorElement>) => void) => (
    <nav aria-label="On this page">
      <ol>
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={item.id === active ? 'location' : undefined}
              onClick={onChoose}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );

  return (
    <>
      <div className="article-toc">
        <h2 className="data-label">In this note</h2>
        {list()}
      </div>
      <details className="article-toc-mobile">
        <summary>
          In this note <span className="toc-sign" aria-hidden="true" />
        </summary>
        {list(closeDisclosure)}
      </details>
    </>
  );
}

/** Folds the phone disclosure away once a section is chosen, so the section is in view. */
function closeDisclosure(event: MouseEvent<HTMLAnchorElement>) {
  const details = event.currentTarget.closest('details');
  if (details) details.open = false;
}
