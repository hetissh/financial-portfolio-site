// Shows a note's saved status (Draft, Example or Published) as the boards' coloured pill.
import type { Research } from '@/lib/content-schema';
import styles from './admin.module.css';

/** Admin-facing names: 'sample' is stored, but the admin and the public site call it Example. */
export const statusLabels: Record<Research['status'], string> = {
  draft: 'Draft',
  sample: 'Example',
  published: 'Published',
};

/**
 * The dot is decorative and the label carries the meaning, so colour is never the only cue.
 * Pass `children` to replace the label (e.g. 'Example, unsaved') while keeping the status colour.
 */
export function StatusPill({
  status,
  children,
}: {
  status: Research['status'];
  children?: React.ReactNode;
}) {
  return (
    <span className={`${styles.badge} ${styles[`badge-${status}`]}`}>
      <span className={styles.badgeDot} aria-hidden="true" />
      {children ?? statusLabels[status]}
    </span>
  );
}
