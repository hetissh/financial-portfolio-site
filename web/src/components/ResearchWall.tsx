// Hangs the notes on a curved wall over the research index stage; it drifts and loops without end.
'use client';

import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { motionPaused, reducedMotion } from '@/lib/motion';

export type WallNote = {
  id: string;
  slug: string;
  title: string;
  category: string;
  entry: string;
  art: ReactNode;
};

/** Degrees between neighbours, and the wall's radius; must match `--wall-*` in stage.css. */
const STEP = 12;
/** The loop needs at least this many cards to fill the visible arc, so short lists repeat. */
const MIN_CARDS = 9;
/** Cards past this angle sit outside the widest screens, so they are hidden from sight and Tab. */
const EDGE = 50;
const DEGREES_PER_PIXEL = 0.075;
const DRIFT = 0.03;

/** How many times the notes are hung so the loop has no gap. One note alone stays still. */
export const wallCopies = (notes: number) => (notes < 2 ? 1 : Math.ceil(MIN_CARDS / notes));

/** Where card `index` hangs, in degrees from the centre, when the wall is turned by `turn`. */
export function wallAngle(index: number, cards: number, turn: number) {
  const angle = ((cards - 1) / 2 - index) * STEP + turn;
  if (cards < MIN_CARDS) return angle;
  const span = cards * STEP;
  return ((((angle + span / 2) % span) + span) % span) - span / 2;
}

export function ResearchWall({ notes }: { notes: WallNote[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const copies = wallCopies(notes.length);
  const count = notes.length * copies;
  const loops = count >= MIN_CARDS;
  // Only the middle copy is real to the keyboard and screen readers; the rest are scenery.
  const main = Math.floor(copies / 2);

  useEffect(() => {
    const element = wrap.current;
    if (!element) return;
    const cards = [...element.querySelectorAll<HTMLElement>('.wall-card')];
    let turn = 0;
    let speed = 0;
    let dragging = false;
    let moved = 0;
    let lastX = 0;
    let lastTime = 0;
    let resting = false;
    let target: number | null = null;
    let frame = 0;

    const draw = () => {
      if (!loops) turn = 0;
      cards.forEach((card, index) => {
        const angle = wallAngle(index, count, turn);
        card.style.setProperty('--angle', `${angle.toFixed(2)}deg`);
        // A focused card is never hidden, or the browser would drop the keyboard's place.
        const hidden = Math.abs(angle) > EDGE && !card.contains(document.activeElement);
        card.style.visibility = hidden ? 'hidden' : '';
      });
    };
    const still = () => reducedMotion() || motionPaused();
    const glide = (to: number) => {
      speed = 0;
      if (reducedMotion()) {
        turn = to;
        draw();
      } else target = to;
      start();
    };
    let previous = 0;
    const tick = (now: number) => {
      frame = 0;
      const elapsed = Math.min(64, now - (previous || now));
      previous = now;
      if (target !== null) {
        const rest = target - turn;
        turn += rest * Math.min(1, elapsed / 110);
        if (Math.abs(rest) < 0.05) {
          turn = target;
          target = null;
        }
        draw();
      } else if (!dragging && Math.abs(speed) > 0.01) {
        speed *= 0.93;
        turn += speed;
        draw();
      } else if (loops && !dragging && !resting && !still()) {
        turn -= (DRIFT * elapsed) / 16;
        draw();
      }
      const idle = target === null && !dragging && Math.abs(speed) <= 0.01;
      if (!idle || (loops && !still())) start();
      else previous = 0;
    };
    function start() {
      if (!frame) frame = requestAnimationFrame(tick);
    }

    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      dragging = true;
      moved = 0;
      speed = 0;
      target = null;
      lastX = event.clientX;
      lastTime = performance.now();
    };
    const move = (event: PointerEvent) => {
      if (!dragging) return;
      const distance = event.clientX - lastX;
      const now = performance.now();
      const change = -distance * DEGREES_PER_PIXEL;
      moved += Math.abs(distance);
      turn += change;
      speed = reducedMotion() ? 0 : (change / Math.max(1, now - lastTime)) * 16;
      lastX = event.clientX;
      lastTime = now;
      if (moved > 5) element.dataset.dragging = '';
      draw();
    };
    const up = () => {
      if (!dragging) return;
      dragging = false;
      delete element.dataset.dragging;
      start();
    };
    // A drag that ends on a card must not open its note.
    const click = (event: MouseEvent) => {
      if (moved > 6) {
        event.preventDefault();
        event.stopPropagation();
      }
      moved = 0;
    };
    // Only sideways scrolling turns the wall; vertical scrolling stays with the page.
    const wheel = (event: WheelEvent) => {
      const across =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.shiftKey
            ? event.deltaY
            : 0;
      if (!across) return;
      event.preventDefault();
      target = null;
      turn -= across * DEGREES_PER_PIXEL * 0.6;
      draw();
    };
    const rest = () => {
      resting = true;
    };
    const resume = () => {
      resting = element.matches(':hover') || element.contains(document.activeElement);
      start();
    };
    // Tabbing to a card turns the wall until that card faces the reader.
    const focus = (event: FocusEvent) => {
      rest();
      const card = (event.target as Element).closest<HTMLElement>('.wall-card');
      const index = card ? cards.indexOf(card) : -1;
      if (index >= 0 && card!.matches(':focus-visible'))
        glide(turn - wallAngle(index, count, turn));
    };
    // Browsers scroll focused cards into view inside the clipped wall, which would shift it.
    const pin = () => {
      element.scrollLeft = 0;
    };

    draw();
    start();
    element.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    element.addEventListener('click', click, true);
    element.addEventListener('wheel', wheel, { passive: false });
    element.addEventListener('pointerenter', rest);
    element.addEventListener('pointerleave', resume);
    element.addEventListener('focusin', focus);
    element.addEventListener('focusout', resume);
    element.addEventListener('scroll', pin);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      element.removeEventListener('click', click, true);
      element.removeEventListener('wheel', wheel);
      element.removeEventListener('pointerenter', rest);
      element.removeEventListener('pointerleave', resume);
      element.removeEventListener('focusin', focus);
      element.removeEventListener('focusout', resume);
      element.removeEventListener('scroll', pin);
    };
  }, [count, loops]);

  return (
    <div ref={wrap} className="wall-view" data-loops={loops ? '' : undefined}>
      <ul className="wall" aria-label="Notes on the wall">
        {Array.from({ length: copies }, (_, copy) =>
          notes.map((note, position) => {
            const repeat = copy !== main;
            return (
              <li
                key={`${copy}-${note.id}`}
                className="wall-card"
                aria-hidden={repeat || undefined}
                style={
                  {
                    '--angle': `${wallAngle(copy * notes.length + position, count, 0).toFixed(2)}deg`,
                  } as React.CSSProperties
                }
              >
                <Link
                  href={`/research/${note.slug}/`}
                  draggable={false}
                  tabIndex={repeat ? -1 : undefined}
                  // Repeats would each prefetch the same page again.
                  prefetch={repeat ? false : undefined}
                >
                  {note.art}
                  <span className="wall-meta data-label">
                    <strong>{note.entry}</strong>
                    <span>{note.category}</span>
                  </span>
                  <span className="wall-title">{note.title}</span>
                </Link>
              </li>
            );
          }),
        )}
      </ul>
    </div>
  );
}
