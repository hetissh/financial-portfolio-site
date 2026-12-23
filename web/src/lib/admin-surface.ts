// Recognises the admin and sign-in routes that share the root layout but not its visitor chrome.

/** First path segments of the protected admin and its account pages (login and recovery). */
const ADMIN_SURFACE_SEGMENTS = new Set([
  'admin',
  'login',
  'forgot-password',
  'reset-password',
  'confirm-email',
]);

/**
 * True when a pathname belongs to the admin or its sign-in flow. The root layout cannot read
 * the URL on the server, so the client-side gate calls this with `usePathname()`; the match is
 * on the whole first segment, with or without the trailing slash the site uses, so a public
 * note slug such as `/research/admin-costs/` or `/administration/` never matches.
 */
export function isAdminSurface(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const [first = ''] = pathname.replace(/^\/+/, '').split('/');
  return ADMIN_SURFACE_SEGMENTS.has(first);
}
