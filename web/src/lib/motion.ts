// Shares the site's motion rules: reduced motion, the Pause motion switch, and list glides.

/** localStorage key and value written by the Pause motion switch; 'paused' stops looping art. */
const STORAGE_KEY = 'fp-motion';
const PAUSED = 'paused';
const CHANGE_EVENT = 'fp-motion-change';

/** True when the visitor's system asks for reduced motion; callers then skip animation. */
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The saved choice. Storage can throw (private windows, blocked cookies); that means playing. */
export function motionPaused(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === PAUSED;
  } catch {
    return document.documentElement.dataset.motion === PAUSED;
  }
}

/** CSS pauses every looping sprite under `html[data-motion='paused']`. */
export function applyMotionChoice() {
  if (motionPaused()) document.documentElement.dataset.motion = PAUSED;
  else delete document.documentElement.dataset.motion;
}

export function setMotionPaused(paused: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, paused ? PAUSED : 'on');
  } catch {
    // The choice still applies to this page through the attribute below.
  }
  if (paused) document.documentElement.dataset.motion = PAUSED;
  else delete document.documentElement.dataset.motion;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Subscribes to this tab's switch and to other tabs' saved choice; returns the clean-up. */
export function onMotionChange(listener: () => void) {
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

const EASE = 'cubic-bezier(.2,.7,.2,1)';
type Positions = Map<string, DOMRect>;

/** Records where each `[data-flip]` item is before a list changes. */
export function flipPositions(root: HTMLElement | null): Positions {
  const positions: Positions = new Map();
  root?.querySelectorAll<HTMLElement>('[data-flip]').forEach((element) => {
    if (element.offsetParent) positions.set(element.dataset.flip!, element.getBoundingClientRect());
  });
  return positions;
}

/** Glides kept items from their old places and fades new ones in, after React has updated. */
export function playFlip(root: HTMLElement | null, before: Positions) {
  if (!root || reducedMotion()) return;
  let added = 0;
  root.querySelectorAll<HTMLElement>('[data-flip]').forEach((element) => {
    if (!element.offsetParent) return;
    const old = before.get(element.dataset.flip!);
    if (!old) {
      element.animate(
        [
          { opacity: 0, transform: 'translateY(14px) scale(.98)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 420, delay: added++ * 60, easing: EASE, fill: 'backwards' },
      );
      return;
    }
    const now = element.getBoundingClientRect();
    const x = old.left - now.left;
    const y = old.top - now.top;
    if (Math.abs(x) < 1 && Math.abs(y) < 1) return;
    element.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], {
      duration: 520,
      easing: EASE,
    });
  });
}
