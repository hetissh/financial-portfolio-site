// Implements validated, versioned admin content operations against D1 and private R2 storage.
import { z } from 'zod';
import {
  legacyCoverIds,
  parseResearch,
  profileSchema,
  researchSchema,
  sortResearch,
  type Profile,
  type Research,
} from '@/lib/content-schema';
import { researchOrderSchema } from '@/lib/research-order';
import { richImageIds } from '@/lib/rich-content';
import {
  ContentValidationError,
  RecordNotFoundError,
  VersionConflictError,
  recordVersion,
  numberLegacyCovers,
  type AdminResearch,
} from '@/lib/admin/store';
import { isManagedResume } from '@/lib/admin/resumes';
import { database } from './bindings';
import { jsonColumn, type OrderRow, type ProfileRow, type ResearchRow } from './portfolio';
import { privateObjectExists, publicObjectExists } from './storage';

const now = () => new Date().toISOString();
const uniqueViolation = (error: unknown) =>
  error instanceof Error && error.message.includes('UNIQUE constraint failed');

function issues(error: z.ZodError) {
  return error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
}

async function rows() {
  const db = database();
  try {
    const [profile, order, research] = await Promise.all([
      db
        .prepare('SELECT id, body, version FROM portfolio_profile WHERE id = 1')
        .first<ProfileRow>(),
      db
        .prepare('SELECT id, note_ids, version FROM portfolio_research_order WHERE id = 1')
        .first<OrderRow>(),
      db
        .prepare('SELECT id, slug, status, body, version FROM portfolio_research ORDER BY id')
        .all<ResearchRow>(),
    ]);
    if (!profile) throw new Error('The cloud profile row is missing.');
    return { profile, order, research: research.results };
  } catch (error) {
    throw new Error('Unable to load cloud admin content.', { cause: error });
  }
}

function collectionVersion(research: Research[], order: string[]) {
  return recordVersion({
    ids: order,
    records: research
      .map((item) => ({ id: item.id, version: recordVersion(item) }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  });
}

const orderIds = (order: OrderRow | null) =>
  order ? researchOrderSchema.parse({ ids: jsonColumn(order.note_ids) }).ids : [];

export async function readCloudAdminContent() {
  const saved = await rows();
  const profile = profileSchema.parse(jsonColumn(saved.profile.body));
  const stored = saved.research.map((item) => jsonColumn(item.body));
  const research = parseResearch(stored);
  const order = orderIds(saved.order);
  return {
    profile,
    profileVersion: recordVersion(profile),
    orderVersion: collectionVersion(research, order),
    research: numberLegacyCovers(
      sortResearch(
        research.map((item) => ({
          ...item,
          file: `${item.slug}.json`,
          version: recordVersion(item),
        })),
        order,
      ) as AdminResearch[],
      legacyCoverIds(stored),
    ),
  };
}

async function profileRow() {
  const row = await database()
    .prepare('SELECT id, body, version FROM portfolio_profile WHERE id = 1')
    .first<ProfileRow>();
  if (!row) throw new Error('Unable to load the cloud profile.');
  return row;
}

async function validateProfileAssets(profile: Profile) {
  if (profile.resume) {
    const exists = isManagedResume(profile.resume)
      ? await privateObjectExists(`resumes/${profile.resume.split('/').at(-1)}`)
      : await publicObjectExists(profile.resume.slice(1));
    if (!exists)
      throw new ContentValidationError([{ path: 'resume', message: 'Upload this résumé again.' }]);
  }
  for (let index = 0; index < profile.certifications.length; index++) {
    const pdf = profile.certifications[index].pdf;
    if (pdf && !(await privateObjectExists(`certifications/${pdf.split('/').at(-1)}`)))
      throw new ContentValidationError([
        { path: `certifications.${index}.pdf`, message: 'Upload this PDF again.' },
      ]);
  }
}

export async function saveCloudProfile(input: unknown, expectedVersion: string) {
  const current = await profileRow();
  const previous = profileSchema.parse(jsonColumn(current.body));
  if (recordVersion(previous) !== expectedVersion) throw new VersionConflictError();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) throw new ContentValidationError(issues(parsed.error));
  await validateProfileAssets(parsed.data);
  const result = await database()
    .prepare(
      'UPDATE portfolio_profile SET body = ?, version = version + 1, updated_at = ? WHERE id = 1 AND version = ?',
    )
    .bind(JSON.stringify(parsed.data), now(), current.version)
    .run();
  if (!result.meta.changes) throw new VersionConflictError();
  return parsed.data;
}

async function validateResearchAssets(record: Research) {
  if (record.download && !(await publicObjectExists(record.download.slice(1))))
    throw new ContentValidationError([
      { path: 'download', message: 'Upload this download again.' },
    ]);
  if (
    record.cover?.type === 'image' &&
    record.cover.imageId &&
    !(await privateObjectExists(`images/${record.cover.imageId}.webp`))
  )
    throw new ContentValidationError([
      { path: 'cover.imageId', message: 'Import this image again.' },
    ]);
  for (const [index, section] of record.sections.entries())
    if (section.body)
      for (const id of richImageIds(section.body.doc))
        if (!(await privateObjectExists(`images/${id}.webp`)))
          throw new ContentValidationError([
            { path: `sections.${index}.body`, message: 'Import this image again.' },
          ]);
  for (const [index, attachment] of record.attachments.entries())
    if (
      attachment.kind === 'excel' &&
      !(await privateObjectExists(`workbooks/${attachment.id}.xlsx`))
    )
      throw new ContentValidationError([
        { path: `attachments.${index}.id`, message: 'Upload this workbook again.' },
      ]);
}

function parseResearchInput(input: unknown) {
  const parsed = researchSchema.safeParse(input);
  if (!parsed.success) throw new ContentValidationError(issues(parsed.error));
  return parsed.data;
}

// Trashed IDs stay reserved so a new note never reuses a deleted note's ID.
async function nextId(research: Research[]) {
  const trash = await database()
    .prepare('SELECT note_id FROM portfolio_research_trash')
    .all<{ note_id: string }>();
  const numbers = [...research.map((item) => item.id), ...trash.results.map((item) => item.note_id)]
    .map((id) => /^note-(\d+)$/.exec(id)?.[1])
    .filter((id): id is string => Boolean(id))
    .map(Number);
  return `note-${String(Math.max(0, ...numbers) + 1).padStart(2, '0')}`;
}

export async function createCloudResearch(input: unknown): Promise<AdminResearch> {
  const saved = await rows();
  const existing = parseResearch(saved.research.map((item) => jsonColumn(item.body)));
  const record = parseResearchInput({ ...(input as object), id: await nextId(existing) });
  if (existing.some((item) => item.slug === record.slug))
    throw new ContentValidationError([{ path: 'slug', message: 'Another note uses this slug.' }]);
  await validateResearchAssets(record);
  try {
    await database()
      .prepare('INSERT INTO portfolio_research (id, slug, status, body) VALUES (?, ?, ?, ?)')
      .bind(record.id, record.slug, record.status, JSON.stringify(record))
      .run();
  } catch (error) {
    if (uniqueViolation(error)) throw new VersionConflictError();
    throw new Error('Unable to create cloud research.', { cause: error });
  }
  return { ...record, file: `${record.slug}.json`, version: recordVersion(record) };
}

async function researchRow(id: string) {
  const row = await database()
    .prepare('SELECT id, slug, status, body, version FROM portfolio_research WHERE id = ?')
    .bind(id)
    .first<ResearchRow>();
  if (!row) throw new RecordNotFoundError(`No research note with ID ${id}`);
  return row;
}

export async function updateCloudResearch(
  id: string,
  input: unknown,
  expectedVersion: string,
): Promise<AdminResearch> {
  const current = await researchRow(id);
  const previous = researchSchema.parse(jsonColumn(current.body));
  if (recordVersion(previous) !== expectedVersion) throw new VersionConflictError();
  const record = parseResearchInput({ ...(input as object), id });
  await validateResearchAssets(record);
  let changes: number;
  try {
    const result = await database()
      .prepare(
        'UPDATE portfolio_research SET slug = ?, status = ?, body = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?',
      )
      .bind(record.slug, record.status, JSON.stringify(record), now(), id, current.version)
      .run();
    changes = result.meta.changes;
  } catch (error) {
    if (uniqueViolation(error))
      throw new ContentValidationError([{ path: 'slug', message: 'Another note uses this slug.' }]);
    throw new Error('Unable to save cloud research.', { cause: error });
  }
  if (!changes) throw new VersionConflictError();
  return { ...record, file: `${record.slug}.json`, version: recordVersion(record) };
}

export async function trashCloudResearch(
  id: string,
  expectedVersion: string,
  removedBy: 'admin-1' | 'admin-2',
) {
  const current = await researchRow(id);
  const record = researchSchema.parse(jsonColumn(current.body));
  if (recordVersion(record) !== expectedVersion) throw new VersionConflictError();
  // D1 runs a batch as one transaction, so the copy and delete succeed or fail together.
  const db = database();
  const [, removed] = await db.batch([
    db
      .prepare(
        'INSERT INTO portfolio_research_trash (note_id, body, removed_by) SELECT id, body, ? FROM portfolio_research WHERE id = ? AND version = ?',
      )
      .bind(removedBy, id, current.version),
    db
      .prepare('DELETE FROM portfolio_research WHERE id = ? AND version = ?')
      .bind(id, current.version),
  ]);
  if (!removed.meta.changes) throw new VersionConflictError();
  return { file: `${record.slug}.json`, trashedTo: 'Cloud trash' };
}

export async function reorderCloudResearch(input: unknown, expectedVersion: string) {
  const saved = await rows();
  const research = parseResearch(saved.research.map((item) => jsonColumn(item.body)));
  const previous = orderIds(saved.order);
  if (collectionVersion(research, previous) !== expectedVersion) throw new VersionConflictError();
  const parsed = researchOrderSchema.safeParse(input);
  if (!parsed.success) throw new ContentValidationError(issues(parsed.error));
  const expectedIds = new Set(research.map((item) => item.id));
  if (
    parsed.data.ids.length !== expectedIds.size ||
    parsed.data.ids.some((id) => !expectedIds.has(id))
  )
    throw new ContentValidationError([
      { path: 'ids', message: 'Include every current note exactly once. Reload first.' },
    ]);
  const result = await database()
    .prepare(
      'UPDATE portfolio_research_order SET note_ids = ?, version = version + 1, updated_at = ? WHERE id = 1 AND version = ?',
    )
    .bind(JSON.stringify(parsed.data.ids), now(), saved.order?.version ?? -1)
    .run();
  if (!result.meta.changes) throw new VersionConflictError();
  return { ids: parsed.data.ids, version: collectionVersion(research, parsed.data.ids) };
}
