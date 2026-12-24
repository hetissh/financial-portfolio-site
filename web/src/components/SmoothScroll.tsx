// Eases mouse-wheel scrolling on the public pages, so the page glides to a stop.
'use client';

import Lenis from 'lenis';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { reducedMotion } from '@/lib/motion';

/**
 * Lenis moves the real scroll position, so sticky parts, find-in-page, the keyboard and
 * scroll-driven CSS keep working. Touch scrolling stays native, and reduced motion or a missing
 * script leaves the browser's own scrolling. Each page starts afresh, so a glide never carries
 * over to the next one.
 */
export function SmoothScroll() {
  const pathname = usePathname();
  useEffect(() => {
    if (reducedMotion()) return;
    const lenis = new Lenis({
      autoRaf: true,
      // Tables and embedded sheets keep their own scrolling.
      allowNestedScroll: true,
      stopInertiaOnNavigate: true,
    });
    // A glide still running would pull the page back from the section a link has just jumped to.
    const settle = () => lenis.scrollTo(window.scrollY, { immediate: true, force: true });
    window.addEventListener('click', settle, true);
    return () => {
      window.removeEventListener('click', settle, true);
      lenis.destroy();
    };
  }, [pathname]);
  return null;
}
