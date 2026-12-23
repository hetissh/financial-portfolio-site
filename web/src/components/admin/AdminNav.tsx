// Lists the five admin sections and marks the one the current route belongs to.
'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './admin.module.css';

const links = [
  {
    href: '/admin/',
    label: 'Overview',
    match: (path: string) => path === '/admin/',
  },
  {
    href: '/admin/home/',
    label: 'Homepage',
    match: (path: string) => path.startsWith('/admin/home/'),
  },
  {
    // The notes list lives on the overview; the editor, new note and preview count as Research.
    href: '/admin/#notes-heading',
    label: 'Research',
    match: (path: string) => path.startsWith('/admin/research/'),
  },
  {
    href: '/admin/profile/',
    label: 'Profile',
    match: (path: string) => path.startsWith('/admin/profile'),
  },
  {
    href: '/admin/admins/',
    label: 'Admin management',
    match: (path: string) => path.startsWith('/admin/admins'),
  },
];

/**
 * The 'Admin' navigation landmark. The header renders it twice, once in the desktop row and once
 * in the phone menu, and CSS shows exactly one, so role queries stay unambiguous. The site and
 * sign-out actions sit beside it in the header rather than inside the landmark.
 */
export function AdminNav() {
  const pathname = usePathname() ?? '/admin/';
  const path = pathname.endsWith('/') ? pathname : `${pathname}/`;

  return (
    <nav className={styles.adminNav} aria-label="Admin">
      {links.map((link) => (
        <Link key={link.href} href={link.href} aria-current={link.match(path) ? 'page' : undefined}>
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
