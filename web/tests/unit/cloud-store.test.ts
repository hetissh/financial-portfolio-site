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
const access = vi.hoisted(() => ({ email: undefined as string | undefined }));
vi.mock('../../src/lib/cloud/access', () => ({ verifiedAccessEmail: async () => access.email }));

const {
  createCloudResearch,
  readCloudAdminContent,
  reorderCloudResearch,
  trashCloudResearch,
  updateCloudResearch,
  saveCloudProfile,
} = await import('../../src/lib/cloud/cloud-store');
const { readPublicPortfolio } = await import('../../src/lib/cloud/reader');
const { accessAdmin, cloudPublicAdmins, cloudUpdateAdmin } =
  await import('../../src/lib/cloud/admins');
const { VersionConflictError } = await import('../../src/lib/admin/store');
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
  access.email = undefined;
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

describe('D1 admin slots behind Cloudflare Access', () => {
  const bind = (id: string, email: string) =>
    state.d1!.sqlite.prepare('UPDATE portfolio_admins SET email = ? WHERE id = ?').run(email, id);
  const request = new Request('https://site.example/admin/');

  it('maps a verified Access email to an active slot only', async () => {
    bind('admin-1', 'one@example.com');
    access.email = 'one@example.com';
    expect((await accessAdmin(request))?.id).toBe('admin-1');
    access.email = 'stranger@example.com';
    expect(await accessAdmin(request)).toBeUndefined();
    access.email = undefined;
    expect(await accessAdmin(request)).toBeUndefined();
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
    access.email = 'two@example.com';
    expect(await accessAdmin(request)).toBeUndefined();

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
