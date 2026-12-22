// Plays the contact band's armillary sprite once when it first scrolls into view.
'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Decorative sprite: one 3.6 s rotation, then it rests on the first frame (WCAG 2.2.2 allows
 * motion under five seconds without a pause control). It stays still without JavaScript, when
 * IntersectionObserver is missing, and under prefers-reduced-motion (the CSS also enforces it).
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
      // Wait until most of the sprite is visible so the single rotation is actually seen.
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
