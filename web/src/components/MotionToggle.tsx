// Pauses or plays the site's looping art and remembers the choice (WCAG 2.2.2).
'use client';

import { useSyncExternalStore } from 'react';
import { motionPaused, onMotionChange, setMotionPaused } from '@/lib/motion';

export function MotionToggle() {
  const paused = useSyncExternalStore(onMotionChange, motionPaused, () => false);
  // The name states the action, so there is no aria-pressed to contradict it.
  const label = paused ? 'Play motion' : 'Pause motion';
  return (
    <button
      type="button"
      className="capsule-button motion-toggle"
      aria-label={label}
      title={label}
      onClick={() => setMotionPaused(!paused)}
    >
      <svg aria-hidden="true" width="11" height="11" viewBox="0 0 12 12">
        <path d={paused ? 'M3 2L10 6L3 10Z' : 'M3 2H5V10H3ZM7 2H9V10H7Z'} fill="currentColor" />
      </svg>
    </button>
  );
}
