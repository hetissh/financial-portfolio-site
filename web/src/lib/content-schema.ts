// Defines runtime contracts for profile, research, covers, links, and attachments.
import { z } from 'zod';
import {
  googleSheetUrl,
  googleEmbedUrl,
  microsoftEmbedUrl,
  microsoftWorkbookUrl,
} from './sheet-embed';
export { googleSheetUrl } from './sheet-embed';
import { releaseReadiness } from './release-readiness';
import { richDocumentSchema } from './rich-content';
import { sceneIds, stableNoteNumber, suggestedScene, DITHER_RANGE } from './artwork';
export const cropSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  zoom: z.number().min(1).max(5),
});

const text = z.string().trim().min(1);
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
  }, 'Use a valid calendar date in YYYY-MM-DD format');
// Public URLs must never carry userinfo that could leak in exported markup.
const publicUrl = z
  .string()
  .url()
  .refine((value) => {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  }, 'Use an HTTPS URL without embedded credentials');
const contactUrl = z.string().refine((value) => {
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}, 'Use a valid mailto or HTTPS URL without embedded credentials');
const localAsset = z
  .string()
  .regex(/^\/(?!\/)[a-zA-Z0-9_./-]+$/)
  .refine((value) => !value.split('/').includes('..'), 'Asset must stay inside public/');

export const logoStyles = ['mark', 'monogram'] as const;
export type LogoStyle = (typeof logoStyles)[number];
export const researchStatuses = ['draft', 'sample', 'published'] as const;
export const sceneCoverSchema = z.object({
  type: z.literal('scene'),
  scene: z.enum(sceneIds, { message: 'Choose a scene' }),
});
const ditherLevel = z.number().int().min(DITHER_RANGE.min).max(DITHER_RANGE.max).default(0);
/** Absent on an image cover means the dither is off, which is how older image covers load. */
export const ditherSchema = z.object({
  enabled: z.boolean(),
  brightness: ditherLevel,
  contrast: ditherLevel,
});
export const imageCoverSchema = z
  .object({
    type: z.literal('image'),
    imageId: z.string().uuid().optional(),
    unsplash: z
      .object({
        imageUrl: z
          .string()
          .url()
          .refine((value) => new URL(value).hostname === 'images.unsplash.com'),
        photoUrl: publicUrl.refine((value) => new URL(value).hostname === 'unsplash.com'),
        photographer: text.max(120),
        photographerUrl: publicUrl.refine((value) => new URL(value).hostname === 'unsplash.com'),
      })
      .optional(),
    crop: cropSchema.optional(),
    dither: ditherSchema.optional(),
  })
  .superRefine((cover, ctx) => {
    if (!cover.imageId && !cover.unsplash)
      ctx.addIssue({ code: 'custom', path: ['imageId'], message: 'Choose an image' });
    if (cover.imageId && !cover.crop)
      ctx.addIssue({ code: 'custom', path: ['crop'], message: 'Crop the image before saving' });
  });
/** A cover is a one-bit scene or an image; a note without one shows its numbered tile. */
export const coverSchema = z.discriminatedUnion('type', [sceneCoverSchema, imageCoverSchema]);
export type Cover = z.infer<typeof coverSchema>;
export type SceneCover = z.infer<typeof sceneCoverSchema>;
export type ImageCover = z.infer<typeof imageCoverSchema>;
export type Dither = z.infer<typeof ditherSchema>;

// Theme drawings, Hero Patterns and generated word covers were retired. Saved notes, cloud
// rows and backups may still hold them, so every read swaps them for the suggested scene
// instead of failing validation. Stored data is not rewritten; the next admin save persists it.
const legacyCoverTypes = new Set([undefined, 'theme', 'hero', 'generated']);
/** Whether a stored (unparsed) note holds a retired cover that reading swaps for a scene. */
export function hasLegacyCover(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const cover = (value as Record<string, unknown>).cover;
  if (!cover || typeof cover !== 'object' || Array.isArray(cover)) return false;
  return legacyCoverTypes.has((cover as { type?: unknown }).type as string | undefined);
}
/** Ids of the stored notes whose legacy cover was swapped on read. */
export function legacyCoverIds(values: unknown[]): Set<string> {
  return new Set(
    values.filter(hasLegacyCover).map((value) => String((value as { id?: unknown }).id).trim()),
  );
}
// A single record does not know its notebook position, so the schema falls back to a hash of
// the id; collection readers then call suggestLegacyCovers with the real note number.
function normaliseLegacyCover(value: unknown) {
  if (!hasLegacyCover(value)) return value;
  const record = value as Record<string, unknown>;
  const number =
    typeof record.noteNumber === 'number' && Number.isInteger(record.noteNumber)
      ? record.noteNumber
      : stableNoteNumber(String(record.id ?? record.slug ?? ''));
  const category = typeof record.category === 'string' ? record.category : '';
  return { ...record, cover: { type: 'scene', scene: suggestedScene(category, number).id } };
}

export const profileSchema = z.object({
  displayName: text,
  monogram: text.max(3),
  // Absent means the default A⁽ⁿ⁾ mark; 'monogram' shows the saved initials instead.
  logo: z.enum(logoStyles).optional(),
  role: text,
  portfolioTitle: text.max(70).optional(),
  headline: text,
  headlineAccent: text.optional(),
  intro: text,
  researchLead: text.max(100).optional(),
  researchAccent: text.max(100).optional(),
  // Optional words over the painting behind the home model; absent shows the painting alone.
  modelHeading: text.max(80).optional(),
  modelText: text.max(240).optional(),
  bio: z.array(text).min(1),
  isPlaceholder: z.boolean(),
  contactLinks: z.array(z.object({ label: text, href: contactUrl })),
  resume: localAsset.optional(),
  resumeLabel: text.max(80).optional(),
  resumeVisible: z.boolean().default(false),
  // Stamped by the admin when a résumé is uploaded and editable there; shown as
  // "PDF, updated March 2026". Older profiles without it simply show "PDF".
  resumeUpdatedAt: isoDate.optional(),
  certifications: z
    .array(
      z
        .object({
          name: text.max(120),
          issuer: text.max(120),
          issuedAt: isoDate.optional(),
          expiresAt: isoDate.optional(),
          credentialId: text.max(120).optional(),
          url: publicUrl.optional(),
          pdf: z
            .string()
            .regex(
              /^\/downloads\/certifications\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.pdf$/,
              'Upload a certification PDF',
            )
            .optional(),
          visible: z.boolean().default(true),
        })
        .refine((item) => !item.expiresAt || !item.issuedAt || item.expiresAt >= item.issuedAt, {
          path: ['expiresAt'],
          message: 'Expiry date must not precede issue date',
        }),
    )
    .max(24)
    .default([]),
  about: z
    .object({
      label: text,
      heading: text,
      accent: z.string().trim(),
      principles: z.array(text.max(160)).max(8),
    })
    .optional(),
  contact: z
    .object({
      label: text,
      heading: text,
      accent: z.string().trim(),
      // Shown under 'Get in touch'; empty falls back to the design sentence (contactIntro).
      intro: z.string().trim().max(200),
      email: z.string().trim().email().optional(),
      emailLabel: text,
      emailSubject: text.max(200),
    })
    .optional(),
});
export const attachmentSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('excel'),
    id: z.string().uuid(),
    label: text.max(120),
    embedUrl: microsoftEmbedUrl.optional(),
    originalUrl: microsoftWorkbookUrl.optional(),
  }),
  z.object({
    kind: z.literal('google'),
    id: z.string().uuid(),
    label: text.max(120),
    url: googleSheetUrl,
    embedUrl: googleEmbedUrl.optional(),
  }),
  z.object({
    kind: z.literal('microsoft'),
    id: z.string().uuid(),
    label: text.max(120),
    embedUrl: microsoftEmbedUrl,
    originalUrl: microsoftWorkbookUrl.optional(),
  }),
]);
export type Attachment = z.infer<typeof attachmentSchema>;
export const researchSchema = z.preprocess(
  normaliseLegacyCover,
  z
    .object({
      id: text,
      slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      title: text,
      summary: text,
      category: text,
      tags: z.array(text),
      publishedAt: isoDate,
      updatedAt: isoDate.optional(),
      status: z.enum(researchStatuses),
      featuredOrder: z.number().int().nonnegative().optional(),
      noteNumber: z.number().int().min(1).max(9999).optional(),
      cover: coverSchema.optional(),
      // The large opening line; empty or absent leaves it off the page.
      question: z.string().trim().default(''),
      sections: z
        .array(
          z
            .object({
              heading: text,
              paragraphs: z.array(text).default([]),
              body: richDocumentSchema.optional(),
              prompts: z.array(text).optional(),
            })
            .refine((section) => Boolean(section.body || section.paragraphs.length), {
              message: 'Add some content to this section',
              path: ['paragraphs'],
            }),
        )
        .min(1),
      sources: z.array(z.object({ title: text, url: publicUrl })).default([]),
      download: localAsset.optional(),
      attachments: z.array(attachmentSchema).max(12).default([]),
      // Present means the author chose to post this note to LinkedIn when it is published. An
      // empty caption uses the summary. LinkedIn allows 3,000 characters, some of them escaped.
      linkedin: z.object({ caption: z.string().trim().max(2500).default('') }).optional(),
    })
    .refine((item) => !item.updatedAt || item.updatedAt >= item.publishedAt, {
      message: 'Update date must not precede publication',
      path: ['updatedAt'],
    }),
);

export type Profile = z.infer<typeof profileSchema>;
export type Research = z.infer<typeof researchSchema>;
export type SiteMode = 'preview' | 'production';
export function parseResearch(value: unknown): Research[] {
  const records = z.array(researchSchema).parse(value);
  for (const key of ['id', 'slug'] as const) {
    if (new Set(records.map((item) => item[key])).size !== records.length)
      throw new Error(`Duplicate research ${key}`);
  }
  return records;
}
export function sortResearch<T extends Research>(records: T[], order: readonly string[] = []): T[] {
  const positions = new Map(order.map((id, index) => [id, index]));
  return [...records].sort(
    (a, b) =>
      (positions.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
        (positions.get(b.id) ?? Number.MAX_SAFE_INTEGER) ||
      (a.featuredOrder ?? Number.MAX_SAFE_INTEGER) - (b.featuredOrder ?? Number.MAX_SAFE_INTEGER) ||
      b.publishedAt.localeCompare(a.publishedAt) ||
      a.id.localeCompare(b.id),
  );
}
/**
 * Re-suggests swapped legacy covers by each note's displayed number, as decided ("rotation by
 * note number"), once a reader knows the notebook order. The admin picker's "Suggested"
 * caption uses the same number, so it marks the scene the note actually shows.
 */
export function suggestLegacyCovers<T extends Research>(
  records: T[],
  legacyIds: ReadonlySet<string>,
  numberOf: (record: T, index: number) => number,
): T[] {
  if (!legacyIds.size) return records;
  return records.map((record, index) =>
    legacyIds.has(record.id)
      ? {
          ...record,
          cover: {
            type: 'scene' as const,
            scene: suggestedScene(record.category, numberOf(record, index)).id,
          },
        }
      : record,
  );
}
export function visibleResearch(
  records: Research[],
  mode: SiteMode,
  order: readonly string[] = [],
): Research[] {
  return sortResearch(
    records.filter(
      (item) => item.status === 'published' || (mode === 'preview' && item.status === 'sample'),
    ),
    order,
  );
}
export function validateRelease(
  profile: Profile,
  records: Research[],
  siteUrl: string | undefined,
) {
  const blocker = releaseReadiness(profile, records, siteUrl).checks.find((check) => !check.ok);
  if (blocker) throw new Error(blocker.error);
}
