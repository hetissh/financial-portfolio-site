// Draws the brand badge as one inline SVG: blue tile, grey shield, and the profile's chosen emblem.
import type { LogoStyle } from '@/lib/content-schema';
import { badgeGeometry } from '@/lib/monogram-icon';
import { logoMarkGeometry, logoMarkTransform } from '@/lib/logo-mark';
import { MonogramText } from './MonogramText';

/**
 * Renders the A⁽ⁿ⁾ outline by default, or the saved initials when the profile chooses a monogram.
 * Decorative: every badge sits inside a labelled link or an aria-hidden wrapper, so it carries
 * no role or label of its own. Colours come from CSS classes so they follow the theme tokens.
 */
export function BrandMark({ logo, monogram }: { logo?: LogoStyle; monogram: string }) {
  const useMonogram = logo === 'monogram';
  return (
    <svg
      className="brand-badge"
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      data-logo={useMonogram ? 'monogram' : 'mark'}
    >
      <rect
        className="brand-badge-tile"
        width="64"
        height="64"
        rx={badgeGeometry.radius}
        fill={badgeGeometry.tile}
      />
      <path
        className="brand-badge-shield"
        d={badgeGeometry.shield}
        fill={badgeGeometry.shieldFill}
      />
      <path
        className="brand-badge-rim"
        d={badgeGeometry.rim}
        fill="none"
        stroke={badgeGeometry.ink}
        strokeWidth="1"
      />
      {useMonogram ? (
        <MonogramText value={monogram} />
      ) : (
        <path
          className="brand-badge-emblem"
          transform={logoMarkTransform}
          d={logoMarkGeometry.path}
          fill={badgeGeometry.ink}
        />
      )}
    </svg>
  );
}
