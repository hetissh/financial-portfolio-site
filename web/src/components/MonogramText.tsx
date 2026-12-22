// Draws saved initials inside the 64-unit brand badge, sized so up to three letters fit the shield.
import { badgeGeometry, monogramTextLayout } from '@/lib/monogram-icon';

export function MonogramText({ value }: { value: string }) {
  const { fontSize, textLength } = monogramTextLayout(value);
  return (
    <text
      className="brand-badge-initials"
      x="32"
      y="39"
      textAnchor="middle"
      fill={badgeGeometry.ink}
      fontSize={fontSize}
      textLength={textLength}
      lengthAdjust={textLength ? 'spacingAndGlyphs' : undefined}
    >
      {value}
    </text>
  );
}
