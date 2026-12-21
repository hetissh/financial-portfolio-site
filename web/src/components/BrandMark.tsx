// Draws the profile's chosen logo inside the badge: the A⁽ⁿ⁾ mark by default, or initials.
import Image from 'next/image';
import type { LogoStyle } from '@/lib/content-schema';
import { logoMark } from '@/lib/logo-mark';
import { MonogramText } from './MonogramText';

export function BrandMark({ logo, monogram }: { logo?: LogoStyle; monogram: string }) {
  if (logo === 'monogram') return <MonogramText value={monogram} />;
  // Decorative: every badge sits inside a labelled link or an aria-hidden wrapper.
  // Served as-is (resampling would soften the one-bit edges) and eagerly, as it is always above the fold.
  return (
    <Image
      className="logo-mark"
      src={logoMark.src}
      width={logoMark.width}
      height={logoMark.height}
      alt=""
      unoptimized
      loading="eager"
    />
  );
}
