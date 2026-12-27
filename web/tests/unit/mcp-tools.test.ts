// Drives the MCP tools through the official client against a disposable copy of the content.
import { cpSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { richDocumentSchema, richText } from '../../src/lib/rich-content';
import { markdownToDocument, MarkdownError } from '../../src/lib/mcp/markdown';
import { portfolioServer } from '../../src/lib/mcp/tools';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const admin = {
  id: 'admin-1' as const,
  name: 'Admin One',
  email: 'one@example.com',
  status: 'active' as const,
  authVersion: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  lastLoginAt: null,
};
let client: Client;
let content: string;

beforeEach(async () => {
  content = path.join(mkdtempSync(path.join(tmpdir(), 'portfolio-mcp-')), 'content');
  cpSync('src/content', content, { recursive: true });
  vi.stubEnv('PORTFOLIO_ADMIN', '1');
  vi.stubEnv('PORTFOLIO_CONTENT_DIR', content);
  vi.stubEnv('PORTFOLIO_ADMIN_TEST_PUBLIC', path.join(content, 'public'));
  vi.spyOn(console, 'info').mockImplementation(() => {});
  const [near, far] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: 'test', version: '1' });
  await portfolioServer(admin, 'Test agent').connect(far);
  await client.connect(near);
});
afterEach(async () => {
  await client.close();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function call(name: string, input: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: input });
  const text = (result.content as { text: string }[])[0].text;
  let value: unknown = text;
  try {
    value = JSON.parse(text);
  } catch {
    /* Some refusals are plain sentences. */
  }
  // Tool replies are checked by the assertions below.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { failed: Boolean(result.isError), value: value as any, text };
}
const draft = {
  title: 'Café margins & moats',
  summary: 'A short summary.',
  category: 'Equity research',
  sections: [{ heading: 'Thesis', markdown: 'Margins **held** up.\n\n- One\n- Two' }],
};

describe('MCP tools', () => {
  it('lists tools that say whether they change anything', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      'get_overview',
      'get_profile',
      'update_profile',
      'list_notes',
      'get_note',
      'create_note',
      'update_note',
      'update_note_section',
      'trash_note',
      'reorder_notes',
      'set_home_page',
    ]);
    for (const tool of tools)
      expect(Boolean(tool.annotations?.readOnlyHint)).toBe(/^(get|list)_/.test(tool.name));
  });

  it('creates a private draft, edits it, publishes it and removes it', async () => {
    const created = await call('create_note', draft);
    expect(created.value).toMatchObject({ slug: 'cafe-margins-moats', status: 'draft' });
    const { id } = created.value;

    const added = await call('update_note_section', {
      id,
      version: created.value.version,
      index: 1,
      section: { heading: 'Risks', markdown: 'Rent.' },
    });
    const published = await call('update_note', {
      id,
      version: added.value.version,
      changes: { status: 'published', noteNumber: 7 },
    });
    expect(published.value.status).toBe('published');
    const note = (await call('get_note', { id: 'cafe-margins-moats' })).value;
    expect(note.note.sections.map((item: { heading: string }) => item.heading)).toEqual([
      'Thesis',
      'Risks',
    ]);
    expect(note.note).toMatchObject({ noteNumber: 7, summary: draft.summary });
    expect(note.note).not.toHaveProperty('file');

    // What get_note returns can be sent straight back, and null clears an optional field.
    const same = await call('update_note', {
      id,
      version: note.version,
      changes: { sections: note.note.sections, noteNumber: null },
    });
    expect((await call('get_note', { id })).value.note).not.toHaveProperty('noteNumber');

    const removed = await call('trash_note', { id, version: same.value.version });
    expect(removed.value).toEqual({ removed: id, title: draft.title });
    expect(readdirSync(path.join(content, 'research'))).not.toContain('cafe-margins-moats.json');
  });

  it('refuses stale versions and invalid content without saving', async () => {
    const { value } = await call('create_note', draft);
    await call('update_note', { id: value.id, version: value.version, changes: { title: 'New' } });
    const stale = await call('update_note', {
      id: value.id,
      version: value.version,
      changes: { title: 'Stale' },
    });
    expect(stale).toMatchObject({ failed: true, text: expect.stringContaining('Read it again') });
    const current = (await call('get_note', { id: value.id })).value;
    expect(current.note.title).toBe('New');
    const invalid = await call('update_note', {
      id: value.id,
      version: current.version,
      changes: { publishedAt: '2026-02-31' },
    });
    expect(invalid).toMatchObject({ failed: true });
    expect(invalid.value.issues[0].path).toBe('publishedAt');
    const unknown = await call('update_note', {
      id: value.id,
      version: current.version,
      changes: { titel: 'Typo' },
    });
    expect(unknown.failed).toBe(true);
    expect((await call('get_note', { id: value.id })).value.version).toBe(current.version);
    expect((await call('get_note', { id: 'missing' })).failed).toBe(true);
  });

  it('keeps the last section and rejects an index past the end', async () => {
    const { value } = await call('create_note', draft);
    const target = { id: value.id, version: value.version };
    expect((await call('update_note_section', { ...target, index: 0, section: null })).failed).toBe(
      true,
    );
    const past = { ...target, index: 2, section: { heading: 'X', markdown: 'Y' } };
    expect((await call('update_note_section', past)).failed).toBe(true);
  });

  it('changes only the profile fields it is given', async () => {
    const before = (await call('get_profile')).value;
    const saved = await call('update_profile', {
      version: before.version,
      changes: { role: 'Analyst', modelText: null, contact: { intro: 'Say hello.' } },
    });
    expect(saved.value.profile).toMatchObject({
      displayName: before.profile.displayName,
      role: 'Analyst',
      contact: { ...before.profile.contact, intro: 'Say hello.' },
    });
    expect(saved.value.profile).not.toHaveProperty('modelText');
    expect(saved.value.version).not.toBe(before.version);
  });

  it('reorders notes and chooses home page notes', async () => {
    const { orderVersion, notes } = (await call('list_notes')).value;
    const ids = notes.map((note: { id: string }) => note.id).reverse();
    const ordered = await call('reorder_notes', { orderVersion, ids });
    expect(ordered.value.ids).toEqual(ids);
    const wanted = !notes[0].onHomePage;
    const chosen = await call('set_home_page', {
      orderVersion: ordered.value.orderVersion,
      id: notes[0].id,
      onHomePage: wanted,
    });
    expect(chosen.value.onHomePage).toBe(wanted);
    expect((await call('reorder_notes', { orderVersion, ids })).failed).toBe(true);
  });
});

describe('Markdown from agents', () => {
  it('becomes valid rich text', () => {
    const document = markdownToDocument(
      [
        '# Title',
        'Plain & **bold _both_** and\n[a link](https://example.com).  ',
        'next',
        '',
        '3. Three',
        '   - Nested',
        '4. Four',
        '',
        '#### Small',
      ].join('\n'),
    );
    expect(richDocumentSchema.safeParse(document).success).toBe(true);
    expect(document.doc.content?.map((node) => node.type)).toEqual([
      'heading',
      'paragraph',
      'orderedList',
      'heading',
    ]);
    expect(document.doc.content?.[2].attrs).toEqual({ start: 3 });
    expect(document.doc.content?.[1].content).toContainEqual({
      type: 'text',
      text: 'both',
      marks: [{ type: 'bold' }, { type: 'italic' }],
    });
    expect(richText(document.doc)).toContain('Plain & bold both and a link');
  });

  it.each(['| a |\n| - |\n| b |', '```\ncode\n```', '> quote', '<b>x</b>', '![a](b.png)', '`x`'])(
    'refuses what the article cannot show: %s',
    (markdown) => expect(() => markdownToDocument(markdown)).toThrow(MarkdownError),
  );

  it('leaves unsafe links to the shared content rules', () => {
    const document = markdownToDocument('[x](javascript:alert(1))');
    expect(richDocumentSchema.safeParse(document).success).toBe(false);
  });
});
