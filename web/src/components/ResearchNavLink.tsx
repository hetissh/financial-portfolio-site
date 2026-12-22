// Marks the Research link as current on the archive and as the active section on note pages.
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function ResearchNavLink() {
  const pathname = usePathname();
  const archive = pathname === '/research/' || pathname === '/research';
  const inResearch = archive || pathname.startsWith('/research/');
  // A note is inside the Research section but is not the archive page itself, so it gets
  // aria-current="true" (same underline) rather than "page".
  return (
    <Link href="/research/" aria-current={archive ? 'page' : inResearch ? 'true' : undefined}>
      Research
    </Link>
  );
}
