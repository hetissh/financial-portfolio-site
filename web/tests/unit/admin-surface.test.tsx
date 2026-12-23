// Checks which routes drop the visitor chrome and how the admin nav marks the current section.
import { afterEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const pathname = vi.hoisted(() => ({ value: '/' as string | null }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));

const { isAdminSurface } = await import('../../src/lib/admin-surface');
const { VisitorOnly } = await import('../../src/components/VisitorOnly');
const { AdminNav } = await import('../../src/components/admin/AdminNav');

afterEach(() => {
  pathname.value = '/';
});

it.each([
  ['/admin/', true],
  ['/admin', true],
  ['/admin/research/qa-images/preview/', true],
  ['/login/', true],
  ['/forgot-password/', true],
  ['/reset-password/?token=abc', true],
  ['/confirm-email/', true],
  ['/', false],
  ['/research/admin-costs/', false],
  ['/administration/', false],
  ['/media/images/x', false],
  [null, false],
])('treats %s as an admin surface: %s', (route, expected) => {
  expect(isAdminSurface(route)).toBe(expected);
});

it('renders visitor chrome on public routes only', () => {
  const chrome = (
    <VisitorOnly>
      <header className="site-header">Site</header>
    </VisitorOnly>
  );
  pathname.value = '/research/';
  expect(renderToStaticMarkup(chrome)).toContain('site-header');
  pathname.value = '/login/';
  expect(renderToStaticMarkup(chrome)).toBe('');
  pathname.value = '/admin/profile/';
  expect(renderToStaticMarkup(chrome)).toBe('');
});

it.each([
  ['/admin/', 'Overview'],
  ['/admin/home/', 'Homepage'],
  ['/admin/research/new/', 'Research'],
  ['/admin/research/qa-images/preview/', 'Research'],
  ['/admin/profile/', 'Profile'],
  ['/admin/admins/', 'Admin management'],
])('marks only one admin link current on %s', (route, current) => {
  pathname.value = route;
  const html = renderToStaticMarkup(<AdminNav />);
  const marked = [...html.matchAll(/aria-current="page"[^>]*>([^<]+)</g)].map((match) => match[1]);
  expect(marked).toEqual([current]);
  // View site and Sign out moved to the header actions, out of the Admin navigation.
  expect(html).not.toContain('View site');
  expect(html).not.toContain('Sign out');
});
