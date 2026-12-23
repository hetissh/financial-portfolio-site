// Reorders research notes and ticks them for the home page, keeping an unsaved order for retry.
'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, GripVertical, Save } from 'lucide-react';
import { z } from 'zod';
import { automaticNoteNumber, noteNumber } from '@/lib/research-order';
import { researchOrderSchema } from '@/lib/research-order';
import { HOME_PAGE_LIMIT, onHomePage } from '@/lib/home-selection';
import { SaveStatus, savedVersion, sendJson, useEditorState, type SaveState } from './fields';
import { HomeToggle, OrganizerRow, type OrganizerNote } from './OrganizerRow';
import styles from './admin.module.css';

export type { OrganizerNote };
const ids = (notes: OrganizerNote[]) => notes.map((note) => note.id);
/** Phones show this many cards until 'Show all' is pressed, as on the overview-phone board. */
const PHONE_PREVIEW_ROWS = 5;
const homeResponseSchema = z.object({ id: z.string(), onHomePage: z.boolean() });
type Drag = {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  original: OrganizerNote[];
  active: boolean;
};

export function ResearchOrganizer({ notes, version }: { notes: OrganizerNote[]; version: string }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const { draft, setDraft, dirty, markSaved, reset, ready } = useEditorState(notes, ids, form);
  // Pointer animation reads the latest order without restarting listeners on each move.
  const current = useRef(draft);
  useEffect(() => {
    current.current = draft;
  }, [draft]);
  const rows = useRef(new Map<string, HTMLLIElement>());
  const handles = useRef(new Map<string, HTMLButtonElement>());
  const drag = useRef<Drag | null>(null);
  const frame = useRef<number | undefined>(undefined);
  const [dragging, setDragging] = useState<string>();
  const [announcement, announce] = useState('');
  const [currentVersion, setVersion] = useState(version);
  const [state, setState] = useState<SaveState>({ tone: 'idle', text: 'Saved order' });
  // Home-page ticks save at once (they are not part of the order draft). `pending` shows the
  // requested tick while its request runs; a failure puts the saved value back.
  const [home, setHome] = useState(() => new Set(notes.filter(onHomePage).map((note) => note.id)));
  const [pending, setPending] = useState<{ id: string; checked: boolean }>();
  const [homeError, setHomeError] = useState<string>();
  const [expanded, setExpanded] = useState(false);
  const busy = state.tone === 'saving' || refreshing || Boolean(pending);
  const homeCount = home.size;

  function move(id: string, destination: number) {
    const previous = current.current;
    const index = previous.findIndex((note) => note.id === id);
    if (index < 0 || destination < 0 || destination >= previous.length || index === destination)
      return;
    const next = [...previous];
    const [note] = next.splice(index, 1);
    next.splice(destination, 0, note);
    current.current = next;
    setDraft(next);
    // A row moved past the phone preview must stay visible, or focus would land on a hidden row.
    if (destination >= PHONE_PREVIEW_ROWS) setExpanded(true);
    announce(
      `${note.title} moved to position ${destination + 1} of ${next.length}. Save order to keep this arrangement.`,
    );
    requestAnimationFrame(() => {
      handles.current.get(id)?.focus({ preventScroll: true });
      if (!drag.current) rows.current.get(id)?.scrollIntoView({ block: 'nearest' });
    });
  }

  useEffect(() => {
    // Pointer movement and edge scrolling share one animation frame while dragging.
    function placeAtPointer() {
      const active = drag.current;
      if (!active?.active) return;
      const elements = [...rows.current.entries()].map(([id, node]) => ({
        id,
        rect: node.getBoundingClientRect(),
      }));
      // Ignore a pointer far outside the cards; dropping there keeps the current arrangement.
      if (!elements.some(({ rect }) => active.x >= rect.left - 24 && active.x <= rect.right + 24))
        return;
      const over = document
        .elementFromPoint(active.x, active.y)
        ?.closest<HTMLElement>('[data-note-id]')?.dataset.noteId;
      const target =
        elements.find((element) => element.id === over) ??
        elements.reduce<(typeof elements)[number] | undefined>((closest, element) => {
          const distance = (candidate: typeof element) =>
            Math.hypot(
              active.x - (candidate.rect.left + candidate.rect.width / 2),
              active.y - (candidate.rect.top + candidate.rect.height / 2),
            );
          return !closest || distance(element) < distance(closest) ? element : closest;
        }, undefined);
      if (!target || target.id === active.id) return;
      const previous = current.current;
      const from = previous.findIndex((note) => note.id === active.id),
        to = previous.findIndex((note) => note.id === target.id);
      if (from < 0 || to < 0) return;
      const source = rows.current.get(active.id)?.getBoundingClientRect();
      const sameRow = source && Math.abs(source.top - target.rect.top) < 8;
      const coordinate = sameRow ? active.x : active.y;
      const middle = sameRow
        ? target.rect.left + target.rect.width / 2
        : target.rect.top + target.rect.height / 2;
      if ((to > from && coordinate < middle) || (to < from && coordinate > middle)) return;
      const next = [...previous];
      const [note] = next.splice(from, 1);
      next.splice(to, 0, note);
      current.current = next;
      setDraft(next);
      announce(`${note.title} moved to position ${to + 1} of ${next.length}.`);
    }
    function tick() {
      const active = drag.current;
      if (!active?.active) {
        frame.current = undefined;
        return;
      }
      const margin = 80;
      const speed =
        active.y < margin
          ? -Math.ceil((margin - active.y) / 6)
          : active.y > innerHeight - margin
            ? Math.ceil((active.y - innerHeight + margin) / 6)
            : 0;
      if (speed) window.scrollBy(0, Math.max(-20, Math.min(20, speed)));
      placeAtPointer();
      frame.current = requestAnimationFrame(tick);
    }
    function pointerMove(event: PointerEvent) {
      const active = drag.current;
      if (!active || event.pointerId !== active.pointerId) return;
      active.x = event.clientX;
      active.y = event.clientY;
      if (!active.active && Math.hypot(active.x - active.startX, active.y - active.startY) >= 6) {
        active.active = true;
        setDragging(active.id);
        // Every row must be laid out to be a drop target, including those a phone collapses.
        setExpanded(true);
        frame.current = requestAnimationFrame(tick);
      }
      if (active.active) {
        event.preventDefault();
        placeAtPointer();
      }
    }
    function finish(cancel: boolean) {
      const active = drag.current;
      if (!active) return;
      drag.current = null;
      setDragging(undefined);
      if (frame.current !== undefined) cancelAnimationFrame(frame.current);
      frame.current = undefined;
      if (cancel && active.active) {
        current.current = active.original;
        setDraft(active.original);
        announce('Drag cancelled. The previous arrangement is restored.');
      } else if (active.active) announce('Card placed. Save order to keep this arrangement.');
      if (active.active)
        requestAnimationFrame(() => handles.current.get(active.id)?.focus({ preventScroll: true }));
    }
    const up = (event: PointerEvent) => {
      if (event.pointerId === drag.current?.pointerId) finish(false);
    };
    const cancel = (event: PointerEvent) => {
      if (event.pointerId === drag.current?.pointerId) finish(true);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && drag.current) {
        event.preventDefault();
        finish(true);
      }
    };
    const blur = () => finish(true);
    window.addEventListener('pointermove', pointerMove, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('pointermove', pointerMove);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', blur);
      if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    };
  }, [setDraft]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || busy || drag.current || !dirty) return;
    setState({ tone: 'saving', text: 'Saving order…' });
    const { ok, payload } = await sendJson(
      '/admin/api/research-order/',
      'PUT',
      { ids: ids(draft) },
      currentVersion,
    );
    if (!ok) {
      setState({
        tone: 'error',
        text: payload.message ?? 'Could not save the order. Your arrangement is still here.',
      });
      return;
    }
    const nextVersion = savedVersion(payload.record);
    const savedOrder = researchOrderSchema.safeParse(
      payload.record && typeof payload.record === 'object' && 'ids' in payload.record
        ? { ids: payload.record.ids }
        : undefined,
    );
    if (
      !nextVersion ||
      !savedOrder.success ||
      JSON.stringify(savedOrder.data.ids) !== JSON.stringify(ids(draft))
    ) {
      setState({
        tone: 'error',
        text: 'The admin returned an invalid order response. Reload before trying again.',
      });
      return;
    }
    setVersion(nextVersion);
    markSaved(draft);
    setState({ tone: 'ok', text: 'Order saved' });
    startRefresh(() => router.refresh());
  }

  /**
   * Ticks or unticks one note for the home page straight away. The request carries the same
   * collection version as the order save, so a change made in another tab is refused rather
   * than overwritten; on success the new version lets an unsaved order still be saved.
   */
  async function saveHome(note: OrganizerNote, checked: boolean) {
    if (!ready || busy || drag.current) return;
    setPending({ id: note.id, checked });
    setHomeError(undefined);
    const { ok, payload } = await sendJson(
      '/admin/api/research-home/',
      'PUT',
      { id: note.id, onHomePage: checked },
      currentVersion,
    );
    setPending(undefined);
    const record = homeResponseSchema.safeParse(payload.record);
    const nextVersion = savedVersion(payload.record);
    if (!ok || !record.success || !nextVersion || record.data.id !== note.id) {
      setHomeError(
        ok
          ? 'The admin returned an invalid response. Reload before trying again.'
          : (payload.issues?.[0]?.message ??
              payload.message ??
              'Could not update the home page. Try again.'),
      );
      return;
    }
    const next = new Set(home);
    if (record.data.onHomePage) next.add(note.id);
    else next.delete(note.id);
    setHome(next);
    setVersion(nextVersion);
    announce(
      `${note.title} ${record.data.onHomePage ? 'is now on' : 'was removed from'} the home page. ${next.size} of ${HOME_PAGE_LIMIT} places used.`,
    );
  }

  const homeFull = homeCount >= HOME_PAGE_LIMIT;
  const showBar = dirty || state.tone === 'saving' || state.tone === 'error' || refreshing;
  const collapsible = draft.length > PHONE_PREVIEW_ROWS;

  return (
    <form
      ref={form}
      onSubmit={save}
      autoComplete="off"
      className={styles.organizer}
      data-order-version={currentVersion}
    >
      <span className={styles.srOnly} id="organizer-keys">
        Focus a number and press an arrow key. Home and End move to the first and last positions;
        Escape cancels a drag.
      </span>
      <p className={styles.srOnly} role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      {homeFull && (
        <p
          className={styles.homeLimit}
          id="home-limit"
          data-tone={homeCount > HOME_PAGE_LIMIT ? 'error' : undefined}
        >
          {homeCount > HOME_PAGE_LIMIT
            ? `${homeCount} notes are ticked, but the home page shows only ${HOME_PAGE_LIMIT}: the earliest ticked. Untick notes until ${HOME_PAGE_LIMIT} remain.`
            : `${HOME_PAGE_LIMIT} notes are on the home page, the most it shows. Untick one to choose another.`}
        </p>
      )}
      {homeError && (
        <div className={styles.notice} data-tone="error" role="alert">
          <p>{homeError}</p>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => window.location.reload()}
          >
            Reload the page
          </button>
        </div>
      )}
      <ol
        id="research-order"
        className={styles.organizerList}
        aria-label="Research card order"
        data-expanded={expanded || undefined}
      >
        {draft.map((note, index) => {
          const checked = pending?.id === note.id ? pending.checked : home.has(note.id);
          return (
            <OrganizerRow
              key={note.id}
              note={note}
              coverNumber={noteNumber(note, automaticNoteNumber(draft, note.id))}
              dragging={dragging === note.id}
              rowRef={(node) => {
                if (node) rows.current.set(note.id, node);
                else rows.current.delete(note.id);
              }}
              tools={
                <>
                  <span className={styles.rowArrows}>
                    <button
                      className={styles.iconButton}
                      type="button"
                      disabled={!ready || busy || index === 0}
                      aria-label={`Move ${note.title} up`}
                      onClick={() => move(note.id, index - 1)}
                    >
                      <ArrowUp size={16} aria-hidden="true" />
                    </button>
                    <button
                      className={styles.iconButton}
                      type="button"
                      disabled={!ready || busy || index === draft.length - 1}
                      aria-label={`Move ${note.title} down`}
                      onClick={() => move(note.id, index + 1)}
                    >
                      <ArrowDown size={16} aria-hidden="true" />
                    </button>
                  </span>
                  {/* The row number is the drag handle: the board shows a plain number, and the
                      grip and grab cursor are the only additions that keep drag discoverable. */}
                  <button
                    type="button"
                    className={styles.dragHandle}
                    disabled={!ready || busy}
                    aria-label={`Reorder ${note.title}`}
                    aria-describedby="organizer-help organizer-keys"
                    ref={(node) => {
                      if (node) handles.current.set(note.id, node);
                      else handles.current.delete(note.id);
                    }}
                    onPointerDown={(event) => {
                      if (!event.isPrimary || event.button !== 0 || !ready || busy) return;
                      event.currentTarget.focus();
                      drag.current = {
                        id: note.id,
                        pointerId: event.pointerId,
                        startX: event.clientX,
                        startY: event.clientY,
                        x: event.clientX,
                        y: event.clientY,
                        original: [...current.current],
                        active: false,
                      };
                    }}
                    onKeyDown={(event) => {
                      const destination = {
                        ArrowUp: index - 1,
                        ArrowLeft: index - 1,
                        ArrowDown: index + 1,
                        ArrowRight: index + 1,
                        Home: 0,
                        End: draft.length - 1,
                      }[event.key];
                      if (destination !== undefined && !drag.current) {
                        event.preventDefault();
                        move(note.id, destination);
                      }
                    }}
                  >
                    <GripVertical size={12} aria-hidden="true" />
                    {String(index + 1).padStart(2, '0')}
                  </button>
                </>
              }
              home={
                <HomeToggle
                  title={note.title}
                  checked={checked}
                  // A ticked note can always be unticked, even above the cap (older content).
                  // Ticks are not disabled while a save runs: that would drop keyboard focus;
                  // saveHome ignores a second change until the first one has finished.
                  disabled={!ready || (!checked && homeFull)}
                  busy={pending?.id === note.id}
                  describedBy={homeFull && !checked ? 'home-limit' : undefined}
                  onChange={(value) => void saveHome(note, value)}
                />
              }
            />
          );
        })}
      </ol>
      {collapsible && (
        <button
          type="button"
          className={styles.showAll}
          aria-expanded={expanded}
          aria-controls="research-order"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? 'Show fewer notes' : `Show all ${draft.length} notes`}
        </button>
      )}
      {/* Static and out of the way while nothing is pending, so it never covers a row; it
          sticks to the bottom of the window only while there is an order to save or a problem.
          The status stays mounted so its live announcements are never lost. */}
      <div
        className={styles.orderBar}
        data-visible={showBar || state.tone === 'ok' || undefined}
        data-sticky={showBar || undefined}
      >
        <SaveStatus
          state={refreshing ? { tone: 'saving', text: 'Updating cards…' } : state}
          dirty={dirty}
        />
        {showBar && (
          <div className={styles.actions}>
            {state.tone === 'error' && (
              <button
                type="button"
                className="button-secondary"
                onClick={() => window.location.reload()}
              >
                Reload saved order
              </button>
            )}
            <button
              type="button"
              className="button-secondary"
              disabled={!ready || busy || !dirty || Boolean(dragging)}
              onClick={() => {
                reset();
                setState({ tone: 'idle', text: 'Saved order' });
                announce('Unsaved arrangement reset.');
              }}
            >
              Reset order
            </button>
            <button
              type="submit"
              className="button-primary"
              disabled={!ready || busy || !dirty || Boolean(dragging)}
            >
              <Save size={16} aria-hidden="true" />
              Save order
            </button>
          </div>
        )}
      </div>
    </form>
  );
}
