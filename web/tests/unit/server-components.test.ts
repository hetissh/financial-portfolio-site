// Guards server components against a pattern that works in Next.js but breaks on Cloudflare.
import { expect, it } from 'vitest';
import { globSync, readFileSync } from 'node:fs';

/**
 * @vitejs/plugin-rsc replaces each exported server component that imports CSS with a wrapper
 * that has none of its properties, so `<Panel.Title>` renders `undefined` and crashes the page
 * only on the Cloudflare build. Export the parts by name instead.
 */
it('exports component parts by name instead of attaching them as properties', () => {
  const files = globSync('src/**/*.tsx');
  expect(files.length).toBeGreaterThan(50);
  const attached = files.filter((file) =>
    /^[A-Z]\w*\.[A-Z]\w* = |Object\.assign\([A-Z]\w*,/m.test(readFileSync(file, 'utf8')),
  );
  expect(attached).toEqual([]);
});
