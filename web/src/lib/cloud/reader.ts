// Reads live visitor content from D1; only published notes and an approved profile leave here.
import { database } from './bindings';
import {
  parsePublicPortfolio,
  type OrderRow,
  type ProfileRow,
  type ResearchRow,
} from './portfolio';

async function rows() {
  const db = database();
  try {
    return await Promise.all([
      db
        .prepare('SELECT id, body, version FROM portfolio_profile WHERE id = 1')
        .first<ProfileRow>(),
      db
        .prepare(
          "SELECT id, slug, status, body, version FROM portfolio_research WHERE status = 'published' ORDER BY id",
        )
        .all<ResearchRow>(),
      db
        .prepare('SELECT id, note_ids, version FROM portfolio_research_order WHERE id = 1')
        .first<OrderRow>(),
    ]);
  } catch (error) {
    throw new Error('Unable to load public portfolio content.', { cause: error });
  }
}

export async function readPublicPortfolio() {
  const [profile, research, order] = await rows();
  return parsePublicPortfolio(profile, research.results, order);
}
