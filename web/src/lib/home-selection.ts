// Chooses the notes in the home page's Selected research and enforces its three-note cap.
import { z } from 'zod';
import type { Research } from './content-schema';

/**
 * Selected research shows at most this many notes. Admin saves refuse a tick that would go past
 * it, but stored content may already tick more (older data or a hand-edited file): reading and
 * `validate:content` accept that and simply show the first three, so nothing stops loading.
 */
export const HOME_PAGE_LIMIT = 3;

export const HOME_PAGE_LIMIT_MESSAGE =
  'Three notes are already on the home page. Untick one in Overview before adding another.';

type Selectable = Pick<Research, 'id' | 'featuredOrder'>;

/** A note is ticked for the home page when it has a `featuredOrder`, whatever its value. */
export const onHomePage = (note: Pick<Research, 'featuredOrder'>) =>
  note.featuredOrder !== undefined;

/**
 * The notes for Selected research, given visible notes already in notebook order.
 * - Ticked notes win. If more than three are ticked, the three with the lowest `featuredOrder`
 *   are kept (notebook order breaks ties, because the sort is stable).
 * - With none ticked, or none of the ticked notes visible, the first three notes in notebook
 *   order are shown instead, so the home page never looks empty while notes exist.
 * Either way the chosen notes keep their notebook order on the page.
 */
export function homePageNotes<T extends Selectable>(ordered: readonly T[]): T[] {
  const ticked = ordered.filter(onHomePage);
  if (!ticked.length) return ordered.slice(0, HOME_PAGE_LIMIT);
  const kept = new Set(
    [...ticked]
      .sort((a, b) => a.featuredOrder! - b.featuredOrder!)
      .slice(0, HOME_PAGE_LIMIT)
      .map((note) => note.id),
  );
  return ordered.filter((note) => kept.has(note.id));
}

/**
 * True when saving `next` would add a note to a home page that is already full. A note that was
 * already ticked may stay ticked, so content saved before the cap (more than three ticked) can
 * still be edited; only new ticks are refused. `others` are every other note, of any status.
 */
export function exceedsHomePageLimit(
  next: Pick<Research, 'featuredOrder'>,
  previous: Pick<Research, 'featuredOrder'> | undefined,
  others: readonly Pick<Research, 'featuredOrder'>[],
) {
  return (
    onHomePage(next) &&
    !(previous && onHomePage(previous)) &&
    others.filter(onHomePage).length >= HOME_PAGE_LIMIT
  );
}

/** Body of the overview's tick request: one note, ticked or not. */
export const homePageChoiceSchema = z
  .object({ id: z.string().trim().min(1).max(200), onHomePage: z.boolean() })
  .strict();
export type HomePageChoice = z.infer<typeof homePageChoiceSchema>;

/**
 * Applies one tick to a note's stored JSON. Only `featuredOrder` changes, so everything else in
 * the stored record (including a retired cover that reading swaps for a scene) is written back
 * exactly as it was. A new tick takes the note's notebook position (0-based) as its
 * `featuredOrder`, as the editor's checkbox does, so the fallback sort for notes missing from the
 * saved order barely moves.
 *
 * @param stored The note's JSON as stored (file or D1 row), already known to be valid.
 * @param ordered Every note in notebook order, including this one.
 * @returns The body to write and whether it changed, or the cap message to show.
 */
export function applyHomePageChoice(
  stored: Record<string, unknown>,
  ordered: readonly Selectable[],
  choice: HomePageChoice,
): { ok: true; body: Record<string, unknown>; changed: boolean } | { ok: false; message: string } {
  const index = ordered.findIndex((note) => note.id === choice.id);
  const current = ordered[index];
  if (!current || onHomePage(current) === choice.onHomePage)
    return { ok: true, body: stored, changed: false };
  if (
    exceedsHomePageLimit(
      { featuredOrder: choice.onHomePage ? index : undefined },
      current,
      ordered.filter((note) => note.id !== choice.id),
    )
  )
    return { ok: false, message: HOME_PAGE_LIMIT_MESSAGE };
  const body = { ...stored };
  if (choice.onHomePage) body.featuredOrder = index;
  else delete body.featuredOrder;
  return { ok: true, body, changed: true };
}
