// Checks when saving a note creates, updates or deletes its LinkedIn post, using the real SQL.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createD1 } from './d1-fake';

const state = vi.hoisted(() => ({ d1: undefined as ReturnType<typeof createD1> | undefined }));
vi.mock('../../src/lib/cloud/bindings', () => ({ database: () => state.d1!.db }));
vi.mock('../../src/lib/cloud/storage', () => ({
  privateObjectExists: async () => true,
  publicObjectExists: async () => true,
}));

const { adminCreateResearch, adminTrashResearch, adminUpdateResearch } =
  await import('../../src/lib/admin/data-source');
const { saveLinkedInConnection } = await import('../../src/lib/linkedin/connection');
const { linkedinAttention, linkedinPostFor, postAgain, syncLinkedInPost } =
  await import('../../src/lib/linkedin/publication');
const { escapeCommentary } = await import('../../src/lib/linkedin/posts-api');

type Note = Awaited<ReturnType<typeof adminCreateResearch>> & {
  linkedinPost?: Awaited<ReturnType<typeof syncLinkedInPost>>;
};
const tokenKey = Buffer.alloc(32, 7).toString('base64');
const urn = 'urn:li:share:123';
const fixture = JSON.parse(readFileSync('tests/fixtures/research-note.json', 'utf8'));
const profile = JSON.parse(readFileSync('src/content/profile.json', 'utf8'));
const created = () => new Response(null, { status: 201, headers: { 'x-restli-id': urn } });
const done = () => new Response(null, { status: 204 });

let linkedin: ReturnType<typeof vi.fn<typeof fetch>>;
const calls = () =>
  linkedin.mock.calls.map(([url, init]) => ({
    method: (init?.headers as Record<string, string>)['X-RestLi-Method'] ?? 'CREATE',
    url: String(url),
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  }));
const methods = () => calls().map((call) => call.method);

const create = (changes: object = {}) =>
  adminCreateResearch({
    ...fixture,
    slug: 'a-note',
    status: 'published',
    linkedin: { caption: 'My caption' },
    ...changes,
  }) as Promise<Note>;
const update = (note: Note, changes: object) =>
  adminUpdateResearch(note.id, { ...note, ...changes }, note.version) as Promise<Note>;
const connect = (id = 'member-1') =>
  saveLinkedInConnection('admin-1', tokenKey, {
    memberUrn: `urn:li:person:${id}`,
    memberName: 'Example Author',
    accessToken: 'test-access-value',
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  });
const sql = (text: string) => state.d1!.sqlite.exec(text);

beforeEach(async () => {
  state.d1?.sqlite.close();
  state.d1 = createD1();
  for (const file of ['0002_linkedin_oauth', '0003_linkedin_connection', '0004_linkedin_post'])
    sql(readFileSync(`cloudflare/migrations/${file}.sql`, 'utf8'));
  state.d1.sqlite
    .prepare('INSERT INTO portfolio_profile (id, body) VALUES (1, ?)')
    .run(JSON.stringify({ ...profile, isPlaceholder: false }));
  sql('UPDATE linkedin_settings SET enabled = 1');
  for (const [name, value] of Object.entries({
    PORTFOLIO_DATA_SOURCE: 'cloudflare',
    LINKEDIN_CLIENT_ID: 'test-client',
    LINKEDIN_CLIENT_SECRET: 'test-client-value',
    LINKEDIN_TOKEN_KEY: tokenKey,
    ADMIN_ORIGIN: 'https://portfolio.example',
    SITE_URL: 'https://portfolio.example',
  }))
    vi.stubEnv(name, value);
  linkedin = vi.fn<typeof fetch>(async (_url, init) =>
    'X-RestLi-Method' in (init!.headers as object) ? done() : created(),
  );
  vi.stubGlobal('fetch', linkedin);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await connect();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('posts an opted-in note once when it is published', async () => {
  const draft = await create({ status: 'draft' });
  expect(methods()).toEqual([]);
  const note = await update(draft, { status: 'published' });
  expect(note.linkedinPost).toMatchObject({
    state: 'posted',
    message: null,
    url: `https://www.linkedin.com/feed/update/${urn}/`,
  });
  expect(calls()[0].body).toMatchObject({
    author: 'urn:li:person:member-1',
    commentary: 'My caption',
    content: {
      article: { source: 'https://portfolio.example/research/a-note/', title: note.title },
    },
  });
  // Edits that do not touch the caption change nothing on LinkedIn.
  await update(note, { title: 'Renamed' });
  expect(methods()).toEqual(['CREATE']);
});

it('never posts drafts, examples or notes that are not opted in', async () => {
  await create({ status: 'draft', slug: 'one' });
  await create({ status: 'sample', slug: 'two' });
  await create({ linkedin: undefined, slug: 'three' });
  expect(methods()).toEqual([]);
  expect(await linkedinAttention()).toEqual([]);
});

it('does nothing at all while LinkedIn is off, and never fails the save', async () => {
  sql('UPDATE linkedin_settings SET enabled = 0');
  expect((await create()).linkedinPost).toBeUndefined();
  sql('DROP TABLE linkedin_settings');
  expect((await create({ slug: 'other' })).slug).toBe('other');
  expect(methods()).toEqual([]);
});

it('uses the summary for an empty caption and updates the post when it changes', async () => {
  const note = await create({ linkedin: { caption: '' } });
  expect(calls()[0].body.commentary).toBe(escapeCommentary(note.summary));
  const edited = await update(note, { linkedin: { caption: 'Better (now)' } });
  expect(calls()[1]).toMatchObject({
    method: 'PARTIAL_UPDATE',
    url: `https://api.linkedin.com/rest/posts/${encodeURIComponent(urn)}`,
    body: { patch: { $set: { commentary: 'Better \\(now\\)' } } },
  });
  expect(edited.linkedinPost).toMatchObject({ state: 'posted', message: null });
});

it.each([
  ['unpublished', (note: Note) => update(note, { status: 'draft' })],
  ['changed to an example', (note: Note) => update(note, { status: 'sample' })],
  ['opted out', (note: Note) => update(note, { linkedin: undefined })],
  ['removed', (note: Note) => adminTrashResearch(note.id, note.version, 'admin-1')],
])('deletes the post when the note is %s', async (_label, change) => {
  await change(await create());
  expect(methods()).toEqual(['CREATE', 'DELETE']);
  expect(await linkedinAttention()).toEqual([]);
});

it('posts again when a note is unpublished and later published', async () => {
  const draft = await update(await create(), { status: 'draft' });
  await update(draft, { status: 'published' });
  expect(methods()).toEqual(['CREATE', 'DELETE', 'CREATE']);
});

it('lists a removed note whose post could not be deleted, and retries it', async () => {
  const note = await create();
  linkedin.mockResolvedValueOnce(new Response(null, { status: 503 }));
  await adminTrashResearch(note.id, note.version, 'admin-1');
  const [left] = await linkedinAttention();
  expect(left).toMatchObject({ noteId: note.id, title: note.title, state: 'posted' });
  expect(left.message).toContain('still up');
  expect(await syncLinkedInPost(note.id)).toMatchObject({ state: 'none', message: null });
  expect(await linkedinAttention()).toEqual([]);
});

it('lists a post left up because LinkedIn was off when its note was unpublished', async () => {
  const note = await create();
  sql('UPDATE linkedin_settings SET enabled = 0');
  await update(note, { status: 'draft' });
  expect(methods()).toEqual(['CREATE']);
  expect((await linkedinAttention())[0].message).toContain('still up');
});

it.each([
  ['a timeout', () => Promise.reject(new Error('timed out'))],
  ['a server error', async () => new Response(null, { status: 500 })],
  ['no post ID', async () => new Response(null, { status: 201 })],
])('never repeats a create after %s until someone has checked', async (_label, answer) => {
  linkedin.mockImplementationOnce(answer);
  const note = await create();
  expect(note.linkedinPost?.state).toBe('unknown');
  const saved = await update(note, { title: 'Edited' });
  await syncLinkedInPost(note.id);
  expect(methods()).toEqual(['CREATE']);
  expect(saved.linkedinPost?.message).toContain('Check your LinkedIn profile');
  expect((await postAgain(note.id))?.state).toBe('posted');
  expect(methods()).toEqual(['CREATE', 'CREATE']);
});

it('treats an interrupted create as uncertain, not as something to repeat', async () => {
  const note = await create();
  sql("UPDATE linkedin_post SET state = 'posting', post_urn = NULL");
  expect((await syncLinkedInPost(note.id))?.state).toBe('posting');
  await postAgain(note.id);
  expect(methods()).toEqual(['CREATE']);
  sql('UPDATE linkedin_post SET changed_at = 0');
  expect((await syncLinkedInPost(note.id))?.state).toBe('unknown');
  expect(methods()).toEqual(['CREATE']);
});

it('sends a refused post once, then again only on request', async () => {
  linkedin.mockResolvedValueOnce(new Response('private detail', { status: 422 }));
  const note = await create();
  expect(methods()).toEqual(['CREATE']);
  expect(note.linkedinPost).toMatchObject({
    state: 'failed',
    message: 'LinkedIn refused the request (422).',
  });
  expect((await syncLinkedInPost(note.id))?.state).toBe('posted');
});

it('asks for a reconnect when LinkedIn ends access, then posts', async () => {
  linkedin.mockResolvedValueOnce(new Response(null, { status: 401 }));
  const note = await create();
  expect(note.linkedinPost?.message).toContain('Reconnect');
  expect((await syncLinkedInPost(note.id))?.message).toContain('Reconnect');
  expect(methods()).toEqual(['CREATE']);
  await connect();
  expect((await syncLinkedInPost(note.id))?.state).toBe('posted');
});

it('does not use a different member to delete a post', async () => {
  const note = await create();
  await connect('member-2');
  const draft = await update(note, { status: 'draft' });
  expect(draft.linkedinPost?.message).toContain('different LinkedIn account');
  expect(methods()).toEqual(['CREATE']);
});

it('never reposts because of an edit when the post is gone from LinkedIn', async () => {
  const note = await create();
  linkedin.mockResolvedValueOnce(new Response(null, { status: 404 }));
  const edited = await update(note, { linkedin: { caption: 'New' } });
  expect(edited.linkedinPost).toMatchObject({
    state: 'unknown',
    message: 'The post is no longer on LinkedIn.',
  });
  expect(methods()).toEqual(['CREATE', 'PARTIAL_UPDATE']);
});

it('says when the post links to an old address', async () => {
  const note = await create();
  const moved = await update(note, { slug: 'a-new-address' });
  expect(moved.linkedinPost?.message).toContain('old address');
  expect((await update(moved, { slug: 'a-note' })).linkedinPost?.message).toBeNull();
});

it('deletes the post if the note is unpublished while it is being posted', async () => {
  linkedin.mockImplementationOnce(async () => {
    sql(
      "UPDATE portfolio_research SET status = 'draft', body = json_set(body, '$.status', 'draft')",
    );
    return created();
  });
  expect((await create()).linkedinPost?.state).toBe('none');
  expect(methods()).toEqual(['CREATE', 'DELETE']);
});

it('waits for a working public address, and offers the post later', async () => {
  vi.stubEnv('SITE_URL', '');
  const note = await create();
  expect(note.linkedinPost?.message).toContain('public address');
  vi.stubEnv('SITE_URL', 'https://portfolio.example');
  state
    .d1!.sqlite.prepare('UPDATE portfolio_profile SET body = ?')
    .run(JSON.stringify({ ...profile, isPlaceholder: true }));
  expect((await syncLinkedInPost(note.id))?.message).toContain('Approve the profile');
  expect(methods()).toEqual([]);
  expect((await linkedinPostFor(note.id))?.message).toBe('This note has not been posted yet.');
});

it('escapes the characters LinkedIn treats as markup', () => {
  expect(escapeCommentary('Q3 (net) #1 @me a_b *c* \\')).toBe(
    'Q3 \\(net\\) \\#1 \\@me a\\_b \\*c\\* \\\\',
  );
});
