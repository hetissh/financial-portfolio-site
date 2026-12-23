// Frames one admin band on the public site's shared column.
import styles from './admin.module.css';

/**
 * One full-width band of an admin page. It reuses the public `.public-frame` (the shared
 * wide-screen width), so the admin and the public site stay aligned at every width. The last band on a page stretches to the
 * bottom of the window, since the admin has no footer. Layouts inside it (card grids, forms) keep
 * their own maximum widths.
 */
export function AdminSection({
  children,
  className,
  labelledBy,
  label,
}: {
  children: React.ReactNode;
  /** Extra classes on the framed inner box, for the page's own grid or stack. */
  className?: string;
  /** Id of the band's visible heading; makes the band a named region for landmark navigation. */
  labelledBy?: string;
  /** Accessible name when the band has no visible heading. */
  label?: string;
}) {
  return (
    <section className={styles.section} aria-labelledby={labelledBy} aria-label={label}>
      <div className={`public-frame ${styles.sectionInner} ${className ?? ''}`}>{children}</div>
    </section>
  );
}

/** The page's single main landmark (the skip-link target), holding its sections in a column. */
export function AdminMain({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className={styles.adminMain}>
      {children}
    </main>
  );
}
