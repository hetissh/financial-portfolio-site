// Draws one row of the overview's research table; ResearchOrganizer owns ordering and saving.
import Link from 'next/link';
import type { Research } from '@/lib/content-schema';
import { ResearchArt } from '@/components/ResearchArt';
import { StatusPill } from './StatusPill';
import styles from './admin.module.css';

export type OrganizerNote = Pick<
  Research,
  'id' | 'slug' | 'title' | 'category' | 'status' | 'cover' | 'noteNumber' | 'featuredOrder'
>;

/**
 * One note in the research table. It only lays out the cells: the reorder controls and the
 * home-page tick are passed in as elements, because their state (drag, pending saves, the
 * three-note cap) belongs to ResearchOrganizer. The grid has three shapes, all in CSS:
 * - 1200 px and wider: one 78 px table row (arrows, number, art, title, category, status,
 *   home, actions), as on the overview board;
 * - 641–1199 px: two lines, with category, status and home under the title;
 * - phone: the board's card (art, title, status, Edit) plus a tools row that keeps reordering
 *   and Preview available.
 * The title link stays the first link in the row: tests and screen-reader link lists use it.
 */
export function OrganizerRow({
  note,
  coverNumber,
  dragging,
  rowRef,
  tools,
  home,
}: {
  note: OrganizerNote;
  /** The number the note's cover shows (custom or automatic), not its row position. */
  coverNumber: string;
  dragging: boolean;
  rowRef: (node: HTMLLIElement | null) => void;
  /** Arrow buttons and the numbered drag handle. */
  tools: React.ReactNode;
  /** The 'On home page' checkbox. */
  home: React.ReactNode;
}) {
  const href = `/admin/research/${encodeURIComponent(note.id)}/`;
  return (
    <li
      ref={rowRef}
      className={styles.organizerRow}
      data-note-id={note.id}
      data-dragging={dragging || undefined}
    >
      <span className={styles.rowTools}>{tools}</span>
      <span className={styles.rowArt}>
        <ResearchArt cover={note.cover} number={coverNumber} privatePreview />
      </span>
      <Link className={styles.rowTitle} href={href}>
        {note.title}
      </Link>
      <span className={styles.rowMeta}>
        <span className={styles.rowCategory}>{note.category}</span>
        <StatusPill status={note.status} />
        {home}
      </span>
      <span className={styles.rowActions}>
        <Link className={styles.rowEdit} href={href} aria-label={`Edit ${note.title}`}>
          Edit
        </Link>
        <Link
          className={styles.rowPreview}
          href={`${href}preview/`}
          aria-label={`Preview ${note.title}`}
        >
          Preview
        </Link>
      </span>
    </li>
  );
}

/**
 * The live 'On home page' tick. The visible label stays short, as on the board; a hidden suffix
 * names the note so each checkbox is unique for screen readers and voice control (the name
 * still starts with the visible words, WCAG 2.5.3). `describedBy` points at the cap message
 * while the home page is full, so a disabled box says why.
 */
export function HomeToggle({
  title,
  checked,
  disabled,
  busy,
  describedBy,
  onChange,
}: {
  title: string;
  checked: boolean;
  disabled: boolean;
  busy: boolean;
  describedBy?: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.homeToggle} data-disabled={disabled || undefined}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-busy={busy || undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.checked)}
      />
      On home page<span className={styles.srOnly}>: {title}</span>
    </label>
  );
}
