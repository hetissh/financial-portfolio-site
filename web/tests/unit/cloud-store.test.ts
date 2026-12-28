// Verifies D1-backed content and admin-slot operations against the real migration SQL.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createD1 } from './d1-fake';

const state = vi.hoisted(() => ({ d1: undefined as ReturnType<typeof createD1> | undefined }));
vi.mock('../../src/lib/cloud/bindings', () => ({ database: () => state.d1!.db }));
vi.mock('../../src/lib/cloud/storage', () => ({
  privateObjectExists: async () => true,
  publicObjectExists: async () => true,
}));
const clerk = vi.hoisted(() => ({ email: undefined as string | undefined }));
vi.mock('../../src/lib/cloud/clerk', () => ({
  inspectClerkSession: async () =>
    clerk.email
      ? { status: 'verified', email: clerk.email, userId: 'user_test' }
      : { status: 'signed-out' },
}));

const {
  createCloudResearch,
  readCloudAdminContent,
  reorderCloudResearch,
  setCloudHomePage,
  trashCloudResearch,
  updateCloudResearch,
  saveCloudProfile,
} = await import('../../src/lib/cloud/cloud-store');
const { readPublicPortfolio } = await import('../../src/lib/cloud/reader');
const { cloudAdmin, cloudPublicAdmins, cloudUpdateAdmin } =
  await import('../../src/lib/cloud/admins');
const { ContentValidationError, VersionConflictError } = await import('../../src/lib/admin/store');
const { AuthInputError } = await import('../../src/lib/admin/auth-store');

const profile = {
  ...JSON.parse(readFileSync('src/content/profile.json', 'utf8')),
  isPlaceholder: false,
};
const note = JSON.parse(readFileSync('tests/fixtures/research-note.json', 'utf8'));
const draft = (slug: string, status = 'draft') => {
  const { id: _id, ...rest } = note;
  void _id;
  return { ...rest, slug, status };
};

beforeEach(() => {
  state.d1 = createD1();
  state.d1.sqlite
    .prepare('INSERT INTO portfolio_profile (id, body) VALUES (1, ?)')
    .run(JSON.stringify(profile));
  clerk.email = undefined;
});

describe('D1 content store', () => {
  it('creates, versions, reorders and trashes notes atomically', async () => {
    const first = await createCloudResearch(draft('first', 'published'));
    const second = await createCloudResearch(draft('second'));
    expect([first.id, second.id]).toEqual(['note-01', 'note-02']);

    const updated = await updateCloudResearch(
      first.id,
      { ...first, title: 'Renamed' },
      first.version,
    );
    await expect(
      updateCloudResearch(first.id, { ...first, title: 'Stale' }, first.version),
    ).rejects.toBeInstanceOf(VersionConflictError);

    const content = await readCloudAdminContent();
    const order = await reorderCloudResearch({ ids: [second.id, first.id] }, content.orderVersion);
    expect(order.ids).toEqual([second.id, first.id]);
    await expect(
      reorderCloudResearch({ ids: [first.id, second.id] }, content.orderVersion),
    ).rejects.toBeInstanceOf(VersionConflictError);

    await trashCloudResearch(first.id, updated.version, 'admin-1');
    const trash = state.d1!.sqlite.prepare('SELECT note_id FROM portfolio_research_trash').all();
    expect(trash).toEqual([{ note_id: first.id }]);
    // A trashed ID stays reserved.
    expect((await createCloudResearch(draft('third'))).id).toBe('note-03');
  });

  it('ticks notes for the home page against the collection version, up to three', async () => {
    const notes: Awaited<ReturnType<typeof createCloudResearch>>[] = [];
    for (const slug of ['one', 'two', 'three', 'four'])
      notes.push(await createCloudResearch(draft(slug)));
    let { orderVersion } = await readCloudAdminContent();
    for (const item of notes.slice(0, 3)) {
      const saved = await setCloudHomePage({ id: item.id, onHomePage: true }, orderVersion);
      expect(saved).toMatchObject({ id: item.id, onHomePage: true });
      expect(saved.version).toBe((await readCloudAdminContent()).orderVersion);
      orderVersion = saved.version;
    }
    await expect(
      setCloudHomePage({ id: notes[3].id, onHomePage: true }, orderVersion),
    ).rejects.toBeInstanceOf(ContentValidationError);
    const stale = orderVersion;
    const removed = await setCloudHomePage({ id: notes[0].id, onHomePage: false }, orderVersion);
    await expect(
      setCloudHomePage({ id: notes[3].id, onHomePage: true }, stale),
    ).rejects.toBeInstanceOf(VersionConflictError);
    await setCloudHomePage({ id: notes[3].id, onHomePage: true }, removed.version);
    const content = await readCloudAdminContent();
    expect(content.research.filter((item) => item.featuredOrder !== undefined)).toHaveLength(3);
    // An editor save cannot add a fourth tick either.
    const first = content.research.find((item) => item.id === notes[0].id)!;
    await expect(
      updateCloudResearch(first.id, { ...first, featuredOrder: 0 }, first.version),
    ).rejects.toBeInstanceOf(ContentValidationError);
  });

  it('refuses a tick when another tab fills the home page between the read and the write', async () => {
    const notes: Awaited<ReturnType<typeof createCloudResearch>>[] = [];
    for (const slug of ['one', 'two', 'three', 'four'])
      notes.push(await createCloudResearch(draft(slug)));
    const { orderVersion } = await readCloudAdminContent();
    // Another writer ticks three notes after this request has checked the version, just before
    // its UPDATE runs: only the count inside the UPDATE can catch that.
    const db = state.d1!.db;
    const prepare = db.prepare.bind(db);
    db.prepare = (sql: string) => {
      if (sql.startsWith('UPDATE portfolio_research SET body = ?1'))
        for (const item of notes.slice(0, 3))
          state
            .d1!.sqlite.prepare(
              'UPDATE portfolio_research SET body = json_set(body, ?, 0) WHERE id = ?',
            )
            .run('$.featuredOrder', item.id);
      return prepare(sql);
    };
    await expect(
      setCloudHomePage({ id: notes[3].id, onHomePage: true }, orderVersion),
    ).rejects.toBeInstanceOf(VersionConflictError);
    const row = state
      .d1!.sqlite.prepare(
        "SELECT json_extract(body, '$.featuredOrder') AS value FROM portfolio_research WHERE id = ?",
      )
      .get(notes[3].id) as { value: unknown };
    expect(row.value).toBeNull();
  });

  it('rejects a stale profile save', async () => {
    const { profileVersion } = await readCloudAdminContent();
    await saveCloudProfile({ ...profile, displayName: 'New name' }, profileVersion);
    await expect(
      saveCloudProfile({ ...profile, displayName: 'Stale' }, profileVersion),
    ).rejects.toBeInstanceOf(VersionConflictError);
  });

  it('serves visitors only published notes', async () => {
    const published = await createCloudResearch(draft('visible', 'published'));
    await createCloudResearch(draft('hidden'));
    await createCloudResearch(draft('sample', 'sample'));
    const result = await readPublicPortfolio();
    expect(result.research.map((item) => item.id)).toEqual([published.id]);
  });
});

describe('D1 admin slots behind Clerk', () => {
  const bind = (id: string, email: string) =>
    state.d1!.sqlite.prepare('UPDATE portfolio_admins SET email = ? WHERE id = ?').run(email, id);
  const request = new Request('https://site.example/admin/');

  it('maps a verified Clerk email to an active slot only', async () => {
    bind('admin-1', 'one@example.com');
    clerk.email = 'one@example.com';
    expect((await cloudAdmin(request))?.id).toBe('admin-1');
    clerk.email = 'stranger@example.com';
    expect(await cloudAdmin(request)).toBeUndefined();
    clerk.email = undefined;
    expect(await cloudAdmin(request)).toBeUndefined();
  });

  it('refuses a disabled slot and keeps one admin active', async () => {
    bind('admin-1', 'one@example.com');
    bind('admin-2', 'two@example.com');
    const [, second] = await cloudPublicAdmins();
    await cloudUpdateAdmin('admin-1', 'admin-2', {
      name: second.name,
      status: 'disabled',
      updatedAt: second.updatedAt,
    });
    clerk.email = 'two@example.com';
    expect(await cloudAdmin(request)).toBeUndefined();

    const [first] = await cloudPublicAdmins();
    await expect(
      cloudUpdateAdmin('admin-2', 'admin-1', {
        name: first.name,
        status: 'disabled',
        updatedAt: first.updatedAt,
      }),
    ).rejects.toBeInstanceOf(AuthInputError);
  });
});
