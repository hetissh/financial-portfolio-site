// Validates D1 rows before they enter the public portfolio renderer.
import {
  legacyCoverIds,
  parseResearch,
  profileSchema,
  suggestLegacyCovers,
  visibleResearch,
  type Profile,
  type Research,
} from '../content-schema';
import { noteNumber, researchOrderSchema } from '../research-order';

export type ProfileRow = { id: number; body: unknown; version: number };
export type ResearchRow = {
  id: string;
  slug: string;
  status: string;
  body: unknown;
  version: number;
};
export type OrderRow = { id: number; note_ids: unknown; version: number };

// D1 returns JSON columns as text; parse them once at the boundary.
export function jsonColumn(value: unknown) {
  return typeof value === 'string' ? (JSON.parse(value) as unknown) : value;
}

export function parsePublicPortfolio(
  profileRow: ProfileRow | null,
  researchRows: ResearchRow[],
  orderRow: OrderRow | null,
): { profile: Profile; research: Research[]; mode: 'production' } {
  if (!profileRow || profileRow.id !== 1) throw new Error('Public profile is unavailable.');
  const profile = profileSchema.parse(jsonColumn(profileRow.body));
  if (profile.isPlaceholder) throw new Error('Public profile is not approved.');
  // D1 has no row-level security, so drop anything unpublished even if a query returned it.
  const publishedRows = researchRows.filter((row) => row.status === 'published');
  const stored = publishedRows.map((row) => jsonColumn(row.body));
  const records = parseResearch(stored);
  for (const row of publishedRows) {
    const record = records.find((entry) => entry.id === row.id);
    if (!record || record.slug !== row.slug || record.status !== row.status)
      throw new Error('A research record does not match its database row.');
  }
  const published = new Set(records.map((record) => record.id));
  const order = orderRow
    ? researchOrderSchema
        .parse({ ids: jsonColumn(orderRow.note_ids) })
        .ids.filter((id) => published.has(id))
    : [];
  const research = suggestLegacyCovers(
    visibleResearch(records, 'production', order),
    legacyCoverIds(stored),
    (note, index) => Number(noteNumber(note, index + 1)),
  );
  return { profile, research, mode: 'production' };
}
