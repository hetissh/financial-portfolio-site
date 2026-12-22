// Loads validated source content and selects records for preview or production.
import { richImageIds } from './rich-content';
import { imageExists } from './admin/images';
import { workbookExists } from './admin/workbooks';
import { isManagedResume, resumeExists } from './admin/resumes';
import { certificationExists } from './admin/certifications';
import { noteNumber, researchOrderSchema } from './research-order';
import fs from 'node:fs';
import path from 'node:path';
import { connection } from 'next/server';
import {
  legacyCoverIds,
  parseResearch,
  profileSchema,
  suggestLegacyCovers,
  visibleResearch,
  validateRelease,
  type SiteMode,
} from './content-schema';
import { readPublicPortfolio } from './cloud/reader';
import { runtimeSetting } from './runtime-env';

export function getSiteMode(): SiteMode {
  const value = runtimeSetting('SITE_MODE') || 'preview';
  if (value !== 'preview' && value !== 'production')
    throw new Error('SITE_MODE must be preview or production.');
  return value;
}
// PORTFOLIO_CONTENT_DIR lets the local admin's browser tests edit a copy of the content.
export function contentRoot() {
  const override =
    runtimeSetting('PORTFOLIO_ADMIN') === '1' ? runtimeSetting('PORTFOLIO_CONTENT_DIR') : undefined;
  return override ? path.resolve(override) : path.join(process.cwd(), 'src/content');
}
export function readProfileFile(root = contentRoot()): unknown {
  return JSON.parse(fs.readFileSync(path.join(root, 'profile.json'), 'utf8'));
}
export function readResearchFiles(root = contentRoot()): { file: string; data: unknown }[] {
  const directory = path.join(root, 'research');
  return fs
    .readdirSync(directory)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => ({
      file,
      data: JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8')),
    }));
}
export function readResearchOrder(root = contentRoot()): string[] {
  const file = path.join(root, 'research-order.json');
  return fs.existsSync(file)
    ? researchOrderSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8'))).ids
    : [];
}
export function assetExists(asset: string) {
  try {
    const root = fs.realpathSync(path.join(process.cwd(), 'public'));
    const file = fs.realpathSync(path.join(root, asset));
    return file.startsWith(`${root}${path.sep}`) && fs.statSync(file).isFile();
  } catch {
    return false;
  }
}
export function loadContent() {
  const root = contentRoot();
  const profile = profileSchema.parse(readProfileFile(root));
  const stored = readResearchFiles(root).map((entry) => entry.data);
  const records = parseResearch(stored);
  if (
    profile.resume &&
    !(isManagedResume(profile.resume)
      ? resumeExists(profile.resume, root)
      : assetExists(profile.resume))
  )
    throw new Error(`Missing local asset: ${profile.resume}`);
  for (const item of profile.certifications)
    if (item.pdf && !certificationExists(item.pdf, root))
      throw new Error(`Missing certification PDF: ${item.pdf}`);
  for (const asset of records
    .map((item) => item.download)
    .filter((value): value is string => Boolean(value))) {
    if (!assetExists(asset)) throw new Error(`Missing local asset: ${asset}`);
  }
  for (const record of records)
    for (const attachment of record.attachments)
      if (attachment.kind === 'excel' && !workbookExists(attachment.id, root))
        throw new Error(`Missing workbook for ${record.slug}: ${attachment.id}`);
  for (const record of records)
    if (
      record.cover?.type === 'image' &&
      !record.cover.unsplash &&
      !imageExists(record.cover.imageId!, root)
    )
      throw new Error(`Missing cover image for ${record.slug}`);
  for (const record of records)
    for (const section of record.sections)
      if (section.body)
        for (const id of richImageIds(section.body.doc))
          if (!imageExists(id, root))
            throw new Error(`Missing article image for ${record.slug}: ${id}`);
  const mode = getSiteMode();
  if (mode === 'production') validateRelease(profile, records, runtimeSetting('SITE_URL'));
  const research = suggestLegacyCovers(
    visibleResearch(records, mode, readResearchOrder(root)),
    legacyCoverIds(stored),
    (note, index) => Number(noteNumber(note, index + 1)),
  );
  return { profile, research, mode };
}

// Cloud requests read current published rows; local static builds keep their
// validated file source and existing export behavior.
export async function loadPublicContent() {
  if (runtimeSetting('PORTFOLIO_DATA_SOURCE') === 'cloudflare') {
    await connection();
    return readPublicPortfolio();
  }
  return loadContent();
}
export function formatDate(value: string) {
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}
/**
 * Note pages print dates as "12 Mar 2026". The parts are joined by hand because locale
 * formats differ ('en' puts the month first; newer ICU writes 'Sept' for 'en-GB').
 */
export function formatNoteDate(value: string) {
  const parts = new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).formatToParts(new Date(`${value}T00:00:00Z`));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('day')} ${part('month')} ${part('year')}`;
}
