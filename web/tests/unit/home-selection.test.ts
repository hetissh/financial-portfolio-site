// Checks the home page's three-note cap: public selection, admin ticks and editor saves.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { researchSchema } from '../../src/lib/content-schema';
import {
  HOME_PAGE_LIMIT_MESSAGE,
  applyHomePageChoice,
  exceedsHomePageLimit,
  homePageNotes,
} from '../../src/lib/home-selection';
import {
  ContentValidationError,
  VersionConflictError,
  createResearch,
  readAdminContent,
  reorderResearch,
  setHomePage,
  updateResearch,
} from '../../src/lib/admin/store';

const note = (id: string, featuredOrder?: number) => ({ id, featuredOrder });

describe('home page selection', () => {
  it('shows ticked notes in notebook order, keeping the three lowest featuredOrder values', () => {
    const ordered = [note('a', 9), note('b'), note('c', 1), note('d', 2), note('e', 1)];
    // Four ticked (older content): 'a' has the highest featuredOrder, so it drops out.
    expect(homePageNotes(ordered).map((item) => item.id)).toEqual(['c', 'd', 'e']);
    expect(homePageNotes([note('a'), note('b', 0)]).map((item) => item.id)).toEqual(['b']);
  });
  it('falls back to the first three notes when none are ticked', () => {
    const ordered = ['a', 'b', 'c', 'd'].map((id) => note(id));
    expect(homePageNotes(ordered).map((item) => item.id)).toEqual(['a', 'b', 'c']);
    expect(homePageNotes([])).toEqual([]);
  });
  it('refuses only a new fourth tick, so notes ticked before the cap stay editable', () => {
    const three = [note('a', 0), note('b', 1), note('c', 2)];
    expect(exceedsHomePageLimit(note('d', 3), note('d'), three)).toBe(true);
    expect(exceedsHomePageLimit(note('d', 3), undefined, three)).toBe(true);
    expect(exceedsHomePageLimit(note('d', 3), note('d', 7), three)).toBe(false);
    expect(exceedsHomePageLimit(note('d'), note('d', 7), three)).toBe(false);
    expect(exceedsHomePageLimit(note('d', 3), note('d'), three.slice(1))).toBe(false);
  });
  it('changes only featuredOrder in the stored body, using the notebook position for a new tick', () => {
    const stored = { id: 'b', title: 'Kept', cover: { type: 'theme', preset: 'forest' } };
    const ordered = [note('a', 0), note('b'), note('c')];
    expect(applyHomePageChoice(stored, ordered, { id: 'b', onHomePage: true })).toEqual({
      ok: true,
      changed: true,
      body: { ...stored, featuredOrder: 1 },
    });
    expect(
      applyHomePageChoice({ ...stored, featuredOrder: 4 }, [note('b', 4)], {
        id: 'b',
        onHomePage: false,
      }),
    ).toEqual({ ok: true, changed: true, body: stored });
    expect(applyHomePageChoice(stored, ordered, { id: 'b', onHomePage: false })).toMatchObject({
      changed: false,
    });
    expect(
      applyHomePageChoice(stored, [note('a', 0), note('c', 1), note('d', 2), note('b')], {
        id: 'b',
        onHomePage: true,
      }),
    ).toEqual({ ok: false, message: HOME_PAGE_LIMIT_MESSAGE });
  });
});

describe('local home page ticks', () => {
  const base = researchSchema.parse({
    ...JSON.parse(fs.readFileSync('tests/fixtures/research-note.json', 'utf8')),
    cover: undefined,
    attachments: [],
    featuredOrder: undefined,
  });
  const sample = (id: string, featuredOrder?: number) => ({
    ...base,
    id,
    slug: id,
    status: 'sample' as const,
    featuredOrder,
    sections: [{ heading: 'Note', paragraphs: ['Content to preserve.'] }],
  });
  let root: string;
  const write = (id: string, value: unknown) =>
    fs.writeFileSync(path.join(root, 'research', `${id}.json`), JSON.stringify(value, null, 2));
  const tick = (
    id: string,
    onHomePage: boolean,
    version = readAdminContent({ root }).orderVersion,
  ) => setHomePage({ id, onHomePage }, { root, expectedVersion: version });
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(tmpdir(), 'portfolio-home-'));
    fs.mkdirSync(path.join(root, 'research'));
    fs.copyFileSync('src/content/profile.json', path.join(root, 'profile.json'));
    for (const id of ['a', 'b', 'c', 'd', 'e']) write(id, sample(id));
  });
  afterEach(() => fs.rmSync(root, { recursive: true }));

  it('saves a tick, returns the new collection version and keeps an order save possible', () => {
    const before = readAdminContent({ root }).orderVersion;
    const saved = tick('b', true, before);
    expect(saved).toMatchObject({ id: 'b', onHomePage: true });
    expect(saved.version).not.toBe(before);
    expect(saved.version).toBe(readAdminContent({ root }).orderVersion);
    expect(readAdminContent({ root }).research.find((item) => item.id === 'b')?.featuredOrder).toBe(
      1,
    );
    // The stale version is refused for both kinds of overview save.
    expect(() => tick('c', true, before)).toThrow(VersionConflictError);
    expect(() =>
      reorderResearch({ ids: ['e', 'd', 'c', 'b', 'a'] }, { root, expectedVersion: before }),
    ).toThrow(VersionConflictError);
    expect(() =>
      reorderResearch({ ids: ['e', 'd', 'c', 'b', 'a'] }, { root, expectedVersion: saved.version }),
    ).not.toThrow();
    expect(tick('b', false)).toMatchObject({ onHomePage: false });
    expect(
      readAdminContent({ root }).research.find((item) => item.id === 'b')?.featuredOrder,
    ).toBeUndefined();
  });
  it('refuses a fourth tick and invalid or unknown requests without writing', () => {
    for (const id of ['a', 'b', 'c']) tick(id, true);
    const bytes = fs.readFileSync(path.join(root, 'research', 'd.json'));
    expect(() => tick('d', true)).toThrow(ContentValidationError);
    expect(() => tick('missing', true)).toThrow('No research note');
    expect(() =>
      setHomePage(
        { id: 'd', onHomePage: 'yes' },
        { root, expectedVersion: readAdminContent({ root }).orderVersion },
      ),
    ).toThrow(ContentValidationError);
    expect(() => setHomePage({ id: 'd', onHomePage: true }, { root })).toThrow(
      VersionConflictError,
    );
    expect(fs.readFileSync(path.join(root, 'research', 'd.json'))).toEqual(bytes);
  });
  it('loads content with more than three ticked and lets each be unticked', () => {
    for (const [index, id] of ['a', 'b', 'c', 'd', 'e'].entries()) write(id, sample(id, index));
    expect(readAdminContent({ root }).research).toHaveLength(5);
    tick('e', false);
    tick('d', false);
    expect(() => tick('e', true)).toThrow(ContentValidationError);
  });
  it('applies the cap to editor saves while letting an already ticked note be saved', () => {
    for (const id of ['a', 'b', 'c']) tick(id, true);
    const content = readAdminContent({ root });
    const d = content.research.find((item) => item.id === 'd')!;
    expect(() =>
      updateResearch(
        'd',
        { ...sample('d'), featuredOrder: 3 },
        { root, expectedVersion: d.version },
      ),
    ).toThrow(ContentValidationError);
    expect(() =>
      createResearch(
        { ...sample('new'), slug: 'new', featuredOrder: 0 },
        { root, trashDir: path.join(root, 'trash') },
      ),
    ).toThrow(ContentValidationError);
    const a = content.research.find((item) => item.id === 'a')!;
    expect(() =>
      updateResearch(
        'a',
        { ...sample('a', a.featuredOrder), title: 'Still on the home page' },
        { root, expectedVersion: a.version },
      ),
    ).not.toThrow();
  });
  it('writes a retired cover back untouched when only the tick changes', () => {
    const legacy = {
      ...sample('b'),
      cover: { type: 'theme', preset: 'forest', word: 'Growth', color: '#123456', variation: 0 },
    };
    write('b', legacy);
    tick('b', true);
    expect(JSON.parse(fs.readFileSync(path.join(root, 'research', 'b.json'), 'utf8'))).toEqual({
      ...legacy,
      featuredOrder: 1,
    });
  });
});
