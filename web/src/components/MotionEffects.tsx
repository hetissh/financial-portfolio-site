// Applies the saved motion choice, the page progress bar and the one-off scroll reveals.
'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { applyMotionChoice, onMotionChange, reducedMotion } from '@/lib/motion';

/**
 * Content is visible in the server HTML. Only after hydration are `[data-reveal]` elements that
 * still sit below the window marked 'waiting' (hidden by CSS) and then 'in' once scrolled to, so
 * a missing script, observer or animation can never leave a section invisible.
 */
export function MotionEffects() {
  const bar = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    applyMotionChoice();
    return onMotionChange(applyMotionChoice);
  }, []);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const page = document.documentElement;
      const distance = Math.max(1, page.scrollHeight - window.innerHeight);
      if (bar.current)
        bar.current.style.transform = `scaleX(${Math.min(1, Math.max(0, window.scrollY / distance))})`;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [pathname]);

  useEffect(() => {
    if (reducedMotion() || typeof IntersectionObserver === 'undefined') return;
    const targets = [
      ...document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-reveal-state])'),
    ].filter((element) => element.getBoundingClientRect().top > window.innerHeight);
    const show = (element: HTMLElement) => {
      element.dataset.revealState = 'in';
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          show(entry.target as HTMLElement);
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.12 },
    );
    for (const element of targets) {
      element.dataset.revealState = 'waiting';
      observer.observe(element);
    }
    // Printing captures the whole page, including sections not scrolled to yet.
    const showAll = () => targets.forEach(show);
    window.addEventListener('beforeprint', showAll);
    return () => {
      observer.disconnect();
      // Unmarked elements are visible, and the next run (React's second one in development, or the
      // next page) can still hide and reveal them.
      for (const element of targets)
        if (element.dataset.revealState === 'waiting') delete element.dataset.revealState;
      window.removeEventListener('beforeprint', showAll);
    };
  }, [pathname]);

  return <div ref={bar} className="page-progress" aria-hidden="true" />;
}
