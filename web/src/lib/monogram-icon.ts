// Chooses the tab icon for the profile's logo: the mark's PNG, or a self-contained initials SVG.
import type { LogoStyle } from './content-schema';
import { logoMark } from './logo-mark';

const tile = '<rect width="44" height="44" rx="6" fill="#ddc986"/>';
const ink = '#00007f';

function svgUrl(body: string) {
  // Encoding the whole SVG also gives each saved logo a distinct, cache-safe URL.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44">${tile}${body}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function monogramIconDataUrl(monogram: string): string {
  const count = Array.from(monogram).length;
  const fontSize = count >= 3 ? 19 : count === 2 ? 26 : 29;
  const textLength = count > 1 ? ' textLength="28" lengthAdjust="spacingAndGlyphs"' : '';
  const initials = monogram.replace(/[&<>"']/g, (character) => {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' } as const)[
      character as '&' | '<' | '>' | '"' | "'"
    ];
  });
  return svgUrl(
    `<text x="22" y="22" text-anchor="middle" dominant-baseline="central" font-family="Georgia,serif" font-size="${fontSize}" fill="${ink}"${textLength}>${initials}</text>`,
  );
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
