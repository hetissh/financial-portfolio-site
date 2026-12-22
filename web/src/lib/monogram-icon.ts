// Chooses the tab icon for the profile's logo and shares the badge geometry with the header.
import type { LogoStyle } from './content-schema';
import { logoMark } from './logo-mark';

/**
 * The 64-unit brand badge from the design: a blue rounded tile, a grey shield and a navy rim.
 * The header SVG, the generated monogram tab icon and the brand-icon script all draw from this,
 * so the three cannot drift apart.
 */
export const badgeGeometry = {
  radius: 14,
  tile: '#2f4fd6',
  shieldFill: '#d9dee8',
  ink: '#0f1730',
  shield:
    'M14 13.5C20 13.5 26.5 12.4 32 9C37.5 12.4 44 13.5 50 13.5V32C50 44.5 41.5 51 32 56C22.5 51 14 44.5 14 32Z',
  rim: 'M17 16.5C22.2 16.4 27.6 15.4 32 12.6C36.4 15.4 41.8 16.4 47 16.5V32C47 42.8 39.6 48.6 32 52.8C24.4 48.6 17 42.8 17 32Z',
} as const;

/**
 * Sizes initials for the badge's 30-unit inner shield: 19 for one letter, 16 for two (the
 * design's 'FP'), 13 for three. Three letters are also squeezed to 24 units so wide glyphs
 * never touch the rim.
 */
export function monogramTextLayout(monogram: string): { fontSize: number; textLength?: number } {
  const count = Array.from(monogram).length;
  if (count >= 3) return { fontSize: 13, textLength: 24 };
  return { fontSize: count === 2 ? 16 : 19 };
}

function escapeXml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' } as const)[
      character as '&' | '<' | '>' | '"' | "'"
    ];
  });
}

/** Self-contained badge SVG markup around an emblem fragment, in badge coordinates. */
export function badgeSvg(emblem: string): string {
  const { radius, tile, shieldFill, ink, shield, rim } = badgeGeometry;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
    `<rect width="64" height="64" rx="${radius}" fill="${tile}"/>` +
    `<path d="${shield}" fill="${shieldFill}"/>` +
    `<path d="${rim}" fill="none" stroke="${ink}" stroke-width="1"/>` +
    `${emblem}</svg>`
  );
}

export function monogramIconDataUrl(monogram: string): string {
  const { fontSize, textLength } = monogramTextLayout(monogram);
  const squeeze = textLength ? ` textLength="${textLength}" lengthAdjust="spacingAndGlyphs"` : '';
  // Tab icons cannot load web fonts, so the initials use a widely installed serif.
  const text = `<text x="32" y="39" text-anchor="middle" font-family="Georgia,serif" font-size="${fontSize}" fill="${badgeGeometry.ink}"${squeeze}>${escapeXml(monogram)}</text>`;
  // Encoding the whole SVG also gives each saved logo a distinct, cache-safe URL.
  return `data:image/svg+xml,${encodeURIComponent(badgeSvg(text))}`;
}

// The mark is fixed artwork, so it is a static PNG; saved initials still need a generated SVG.
export function logoIcon(
  logo: LogoStyle | undefined,
  monogram: string,
): { url: string; type: string; sizes: string } {
  return logo === 'monogram'
    ? { url: monogramIconDataUrl(monogram), type: 'image/svg+xml', sizes: 'any' }
    : { url: logoMark.icon, type: 'image/png', sizes: '64x64' };
}
