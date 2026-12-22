// Confirms the chosen logo produces the right XML-safe browser icon.
import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { logoIcon, monogramIconDataUrl } from '../../src/lib/monogram-icon';
import { logoMark, logoMarkGeometry } from '../../src/lib/logo-mark';
import { BrandMark } from '../../src/components/BrandMark';
import { draftToProfile, profileToDraft } from '../../src/lib/admin/form';
import { loadContent } from '../../src/lib/content';

it('uses the A⁽ⁿ⁾ artwork by default and initials only when chosen', () => {
  expect(logoIcon(undefined, 'FP')).toEqual({
    url: logoMark.icon,
    type: 'image/png',
    sizes: '64x64',
  });
  expect(logoIcon('mark', 'FP')).toEqual(logoIcon(undefined, 'FP'));
  expect(logoIcon('monogram', 'FP')).toEqual({
    url: monogramIconDataUrl('FP'),
    type: 'image/svg+xml',
    sizes: 'any',
  });
  // The header badge is one decorative inline SVG drawing the vector outline, not the PNG.
  const header = renderToStaticMarkup(<BrandMark monogram="FP" />);
  expect(header).toContain('data-logo="mark"');
  expect(header).toContain('rx="14"');
  expect(header).toContain('aria-hidden="true"');
  expect(header).toContain(`d="${logoMarkGeometry.path}"`);
  expect(header).not.toContain('<img');
  expect(header).not.toContain('>FP</text>');
  const monogram = renderToStaticMarkup(<BrandMark logo="monogram" monogram="FP" />);
  expect(monogram).toContain('data-logo="monogram"');
  expect(monogram).toContain('>FP</text>');
  expect(monogram).not.toContain(logoMarkGeometry.path);
});

it('sizes initials so one to three letters fit inside the shield', () => {
  const sizes = ['A', 'FP', 'ABC'].map((value) =>
    renderToStaticMarkup(<BrandMark logo="monogram" monogram={value} />),
  );
  expect(sizes[0]).toContain('font-size="19"');
  expect(sizes[1]).toContain('font-size="16"');
  expect(sizes[1]).not.toContain('textLength');
  expect(sizes[2]).toContain('font-size="13"');
  expect(sizes[2]).toContain('textLength="24"');
});

it('ships the mark and tab icon as PNG files in public/', () => {
  for (const asset of [logoMark.src, logoMark.icon]) {
    const file = readFileSync(path.resolve(process.cwd(), 'public', asset.slice(1)));
    // PNG signature, then the IHDR width and height.
    expect(file.subarray(1, 4).toString('latin1')).toBe('PNG');
    const size = [file.readUInt32BE(16), file.readUInt32BE(20)];
    expect(size).toEqual(asset === logoMark.icon ? [64, 64] : [80, 72]);
  }
});

it('saves only the non-default logo choice from the admin draft', () => {
  const { profile } = loadContent();
  const draft = profileToDraft({ ...profile, logo: undefined });
  expect(draft.logo).toBe('mark');
  expect(draftToProfile(draft).logo).toBeUndefined();
  expect(draftToProfile({ ...draft, logo: 'monogram' }).logo).toBe('monogram');
});

it('changes with the monogram and escapes characters that could alter SVG markup', () => {
  const first = monogramIconDataUrl('A');
  const second = monogramIconDataUrl('ABC');
  expect(first).not.toBe(second);
  const svg = decodeURIComponent(second.split(',')[1]);
  expect(svg).toContain('>ABC</text>');
  // The tab icon is the same blue badge as the header, with navy initials on the shield.
  expect(svg).toContain('viewBox="0 0 64 64"');
  expect(svg).toContain('rx="14" fill="#2f4fd6"');
  expect(svg).toContain('fill="#d9dee8"');
  expect(svg).toContain('fill="#0f1730"');
  const escaped = decodeURIComponent(monogramIconDataUrl('<&').split(',')[1]);
  expect(escaped).toContain('&lt;&amp;</text>');
  expect(escaped).not.toContain('<&');
});
