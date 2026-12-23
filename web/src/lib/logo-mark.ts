// Locates the default A⁽ⁿ⁾ mark, shared by the header badge, admin previews and the tab icon.
// The artwork is the supplied blackletter (UnifrakturMaguntia, OFL) render, navy with no badge.
import geometry from './logo-mark.json';

export const logoMark = {
  // 80×72 transparent PNG: a 2× render of the bare mark, still composited by the social card.
  src: '/images/brand/logo-mark.png',
  width: 40,
  height: 36,
  // 64 px square tab icon of the whole blue badge; public/favicon.ico holds 16/32/48 px renders.
  // Browsers cache tab icons by URL for a long time, so rename this file whenever its artwork changes.
  icon: '/images/brand/logo-badge.png',
} as const;

/**
 * The same mark as a vector outline in a 31×28 box (glyph spans x 0–31, y 3.55–23.35).
 * The header badge draws this path so the emblem stays crisp at every size, where the
 * one-bit PNG would blur when shrunk to a ~24-unit glyph.
 */
export const logoMarkGeometry: { viewBox: string; path: string } = geometry;

/**
 * Places the outline in the 64-unit badge: scaled to 24 units wide (24 / 31) and centred on
 * x = 32 inside the shield, matching the emblem box measured on the design's badge.
 */
export const logoMarkTransform = 'translate(20 24) scale(0.774)';
