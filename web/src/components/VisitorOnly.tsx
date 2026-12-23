// Leaves visitor chrome (header, preview strip, contact band, footer) out of admin and sign-in routes.
'use client';

import { usePathname } from 'next/navigation';
import { isAdminSurface } from '@/lib/admin-surface';

/**
 * Renders its children everywhere except on admin and sign-in routes. The root layout is a
 * Server Component and cannot read the URL, so the decision is made here with `usePathname()`,
 * which resolves during server rendering in the Node admin, the Cloudflare Worker and the static
 * export alike: the chrome is absent from the admin's HTML, not hidden after hydration. Children
 * stay server-rendered; this boundary only decides whether to include them.
 */
export function VisitorOnly({ children }: { children: React.ReactNode }) {
  return isAdminSurface(usePathname()) ? null : children;
}
