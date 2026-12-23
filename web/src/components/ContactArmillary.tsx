// Turns the contact band's armillary sprite once it has scrolled into view.
'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Decorative sprite: it starts turning when first seen and keeps turning until the visitor uses
 * Pause motion (WCAG 2.2.2). It stays still without JavaScript, when IntersectionObserver is
 * missing, and under prefers-reduced-motion (the CSS also enforces it).
 */
export function ContactArmillary() {
  const ref = useRef<HTMLSpanElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setPlaying(true);
        observer.disconnect();
      },
      // Wait until most of the sprite is visible so the turn starts where it is seen.
      { threshold: 0.6 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <span
      ref={ref}
      className="contact-armillary"
      data-playing={playing ? '' : undefined}
      aria-hidden="true"
    />
  );
}
