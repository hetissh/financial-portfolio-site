// The home stage: tells CSS how far it has scrolled away, so the title can spread and fade.
'use client';

import { useEffect, useRef, type ComponentProps } from 'react';
import { reducedMotion } from '@/lib/motion';

/**
 * Sets `--exit` from 0 (at rest) to 1 (scrolled past) on the section. Only the title uses it; the
 * picture behind stays fixed. Without JavaScript, or with reduced motion, it stays at rest.
 */
export function HeroStage(props: ComponentProps<'section'>) {
  const stage = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = stage.current;
    if (!element || reducedMotion()) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const box = element.getBoundingClientRect();
      const exit = Math.min(1, Math.max(0, -box.top / Math.max(1, box.height)));
      element.style.setProperty('--exit', exit.toFixed(3));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // A reload or Back can restore a scrolled position before any scroll event.
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);
  return <section {...props} ref={stage} />;
}
