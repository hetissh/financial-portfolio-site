// Feeds pointer positions to CSS so cards can tilt without React updates.
'use client';

import { useRef, type ReactNode } from 'react';
import { motionPaused, reducedMotion } from '@/lib/motion';

/** Depth belongs to mouse pointers only: phones get the plain layout, as the design asks. */
const still = (pointerType: string) => pointerType !== 'mouse' || reducedMotion() || motionPaused();

const share = (event: React.PointerEvent, box: DOMRect) => ({
  x: (event.clientX - box.left) / box.width - 0.5,
  y: (event.clientY - box.top) / box.height - 0.5,
});

/**
 * Sets `--mx`/`--my` (-0.5 to 0.5) on the hovered `[data-tilt]` element inside it. The CSS decides
 * what moves; leaving the element clears the values so it settles back.
 */
export function TiltGroup({ children, className }: { children: ReactNode; className?: string }) {
  const current = useRef<HTMLElement | null>(null);
  const settle = () => {
    current.current?.style.removeProperty('--mx');
    current.current?.style.removeProperty('--my');
    current.current = null;
  };
  return (
    <div
      className={className}
      onPointerMove={(event) => {
        const target = (event.target as Element).closest<HTMLElement>('[data-tilt]');
        if (target !== current.current) settle();
        if (!target || still(event.pointerType)) return;
        current.current = target;
        const { x, y } = share(event, target.getBoundingClientRect());
        target.style.setProperty('--mx', x.toFixed(3));
        target.style.setProperty('--my', y.toFixed(3));
      }}
      onPointerLeave={settle}
    >
      {children}
    </div>
  );
}
