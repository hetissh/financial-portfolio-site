// Confirms the chosen logo produces the right XML-safe browser icon.
import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { logoIcon, monogramIconDataUrl } from '../../src/lib/monogram-icon';
import { logoMark } from '../../src/lib/logo-mark';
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
  const header = renderToStaticMarkup(<BrandMark monogram="FP" />);
  expect(header).toContain(`src="${logoMark.src}"`);
  expect(header).toContain('alt=""');
  expect(header).not.toContain('loading="lazy"');
  expect(header).not.toContain('>FP</text>');
  expect(renderToStaticMarkup(<BrandMark logo="monogram" monogram="FP" />)).toContain('>FP</text>');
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
  expect(svg).toContain('fill="#ddc986"');
  expect(svg).toContain('fill="#00007f"');
  const escaped = decodeURIComponent(monogramIconDataUrl('<&').split(',')[1]);
  expect(escaped).toContain('&lt;&amp;</text>');
  expect(escaped).not.toContain('<&');
});
