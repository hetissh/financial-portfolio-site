// Checks which routes mark the header's Research link as the current page or section.
import { afterEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const pathname = vi.hoisted(() => ({ value: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));

const { ResearchNavLink } = await import('../../src/components/ResearchNavLink');

afterEach(() => {
  pathname.value = '/';
});

it.each([
  ['/', null],
  ['/research', 'page'],
  ['/research/', 'page'],
  ['/research/showcase-formatting/', 'true'],
  ['/researchers/', null],
])('marks %s as %s', (route, current) => {
  pathname.value = route;
  const markup = renderToStaticMarkup(<ResearchNavLink />);
  if (current) expect(markup).toContain(`aria-current="${current}"`);
  else expect(markup).not.toContain('aria-current');
});
