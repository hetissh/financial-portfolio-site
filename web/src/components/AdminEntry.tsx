// Links the combined site's visitor shell to its protected admin route.
import Link from 'next/link';
export function AdminEntry({
  className,
  children = 'Admin',
}: {
  className?: string;
  /** The label's markup, when the link needs more than plain text. */
  children?: React.ReactNode;
}) {
  return (
    <Link className={className} href="/admin/" prefetch={false}>
      {children}
    </Link>
  );
}
