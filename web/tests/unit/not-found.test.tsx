// Checks the 404 page markup that Back to top, the boards and the e2e route test rely on.
import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import NotFound from '../../src/app/not-found';

const markup = renderToStaticMarkup(<NotFound />);

it('keeps one focusable heading that labels the section', () => {
  expect(markup.match(/<h1/g)).toHaveLength(1);
  expect(markup).toContain('<h1 id="top" tabindex="-1">A little off the page</h1>');
  expect(markup).toContain('<section class="public-section" aria-labelledby="top">');
});

it('links back to home and the research index', () => {
  expect(markup).toMatch(/<a class="button-primary" href="\/">Go to home<\/a>/);
  // Next adds the trailing slash from next.config at runtime; the test renders without it.
  expect(markup).toMatch(
    /<a class="button-secondary" href="\/research\/?">Browse the research<\/a>/,
  );
});

it('describes the one-bit artwork at its native size', () => {
  expect(markup).toContain(
    'alt="A one-bit dithered empty archway with steps, and a loose page on a chequered floor."',
  );
  expect(markup).toMatch(/width="240" height="186"/);
});
