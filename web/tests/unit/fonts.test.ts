// Guards the heading font against the Cloudflare build's next/font fallbacks.
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const theme = readFileSync('src/styles/theme.css', 'utf8');

it('names the heading font directly, never through a next/font variable', () => {
  // Vinext appends `sans-serif` to each next/font variable, which ends the stack early.
  const stack = /--serif: ([^;]+);/.exec(theme)![1];
  expect(stack.startsWith("'Instrument Serif',")).toBe(true);
  expect(stack).not.toContain('var(');
  expect(stack).not.toContain('sans-serif');
});

it('serves every heading font file it declares', () => {
  const files = [...theme.matchAll(/url\('(\/fonts\/[^']+)'\)/g)].map((match) => match[1]);
  expect(files).toHaveLength(4);
  for (const file of files) expect(existsSync(`public${file}`)).toBe(true);
});
