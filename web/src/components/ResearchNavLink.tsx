// Identifies the archive link when it points to the current page.
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function ResearchNavLink() {
  const pathname = usePathname();
  const archive = pathname === '/research/' || pathname === '/research';
  return (
    <Link href="/research/" aria-current={archive ? 'page' : undefined}>
      Research
    </Link>
  );
}
