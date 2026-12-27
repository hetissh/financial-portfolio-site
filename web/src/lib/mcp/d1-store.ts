// Stores connected agents for the Cloudflare admin in D1 (migration 0005).
import { database } from '@/lib/cloud/bindings';
import {
  clientSchema,
  codeSchema,
  grantSchema,
  MAX_IDLE_CLIENTS,
  type AgentStore,
} from './records';

const codeColumns = `hash, client_id AS clientId, admin_id AS adminId,
  admin_version AS adminVersion, redirect_uri AS redirectUri, challenge, expires_at AS expiresAt`;
const grantColumns = `id, client_id AS clientId, client_name AS clientName, admin_id AS adminId,
  admin_version AS adminVersion, access_hash AS accessHash, access_expires_at AS accessExpiresAt,
  refresh_hash AS refreshHash, refresh_expires_at AS refreshExpiresAt,
  previous_refresh_hash AS previousRefreshHash, rotated_at AS rotatedAt,
  created_at AS createdAt, last_used_at AS lastUsedAt`;

async function oneGrant(where: string, ...values: unknown[]) {
  const row = await database()
    .prepare(`SELECT ${grantColumns} FROM mcp_grants WHERE ${where}`)
    .bind(...values)
    .first();
  return row ? grantSchema.parse(row) : undefined;
}

export const d1AgentStore: AgentStore = {
  async addClient(client) {
    const db = database();
    await db.batch([
      db
        .prepare(
          `DELETE FROM mcp_clients WHERE id IN (
             SELECT id FROM mcp_clients
             WHERE id NOT IN (SELECT client_id FROM mcp_grants)
             ORDER BY created_at DESC, id LIMIT -1 OFFSET ?)`,
        )
        .bind(MAX_IDLE_CLIENTS - 1),
      db
        .prepare(
          'INSERT INTO mcp_clients (id, name, redirect_uris, created_at) VALUES (?, ?, ?, ?)',
        )
        .bind(client.id, client.name, JSON.stringify(client.redirectUris), client.createdAt),
    ]);
  },
  async client(id) {
    const row = await database()
      .prepare(
        'SELECT id, name, redirect_uris AS redirectUris, created_at AS createdAt FROM mcp_clients WHERE id = ?',
      )
      .bind(id)
      .first<{ redirectUris: string }>();
    return row
      ? clientSchema.parse({ ...row, redirectUris: JSON.parse(row.redirectUris) })
      : undefined;
  },
  async addCode(code) {
    const db = database();
    await db.batch([
      db.prepare('DELETE FROM mcp_codes WHERE expires_at <= ?').bind(Date.now()),
      db
        .prepare(
          `INSERT INTO mcp_codes
             (hash, client_id, admin_id, admin_version, redirect_uri, challenge, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          code.hash,
          code.clientId,
          code.adminId,
          code.adminVersion,
          code.redirectUri,
          code.challenge,
          code.expiresAt,
        ),
    ]);
  },
  async takeCode(hash) {
    const row = await database()
      .prepare(`DELETE FROM mcp_codes WHERE hash = ? RETURNING ${codeColumns}`)
      .bind(hash)
      .first();
    return row ? codeSchema.parse(row) : undefined;
  },
  async addGrant(grant) {
    const db = database();
    await db.batch([
      db
        .prepare(
          'DELETE FROM mcp_grants WHERE refresh_expires_at <= ? OR (client_id = ? AND admin_id = ?)',
        )
        .bind(Date.now(), grant.clientId, grant.adminId),
      db
        .prepare(
          `INSERT INTO mcp_grants
             (id, client_id, client_name, admin_id, admin_version, access_hash, access_expires_at,
              refresh_hash, refresh_expires_at, previous_refresh_hash, rotated_at, created_at,
              last_used_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          grant.id,
          grant.clientId,
          grant.clientName,
          grant.adminId,
          grant.adminVersion,
          grant.accessHash,
          grant.accessExpiresAt,
          grant.refreshHash,
          grant.refreshExpiresAt,
          grant.previousRefreshHash,
          grant.rotatedAt,
          grant.createdAt,
          grant.lastUsedAt,
        ),
    ]);
  },
  grantByAccess: (hash) => oneGrant('access_hash = ?', hash),
  grantByRefresh: (hash) => oneGrant('refresh_hash = ? OR previous_refresh_hash = ?', hash, hash),
  async rotateGrant(refreshHash, next) {
    const result = await database()
      .prepare(
        `UPDATE mcp_grants SET access_hash = ?, access_expires_at = ?, refresh_hash = ?,
           refresh_expires_at = ?, rotated_at = ?, previous_refresh_hash = ?
         WHERE refresh_hash = ?`,
      )
      .bind(
        next.accessHash,
        next.accessExpiresAt,
        next.refreshHash,
        next.refreshExpiresAt,
        next.rotatedAt,
        refreshHash,
        refreshHash,
      )
      .run();
    return result.meta.changes === 1;
  },
  async markUsed(id, at) {
    await database()
      .prepare('UPDATE mcp_grants SET last_used_at = ? WHERE id = ?')
      .bind(at, id)
      .run();
  },
  async removeGrant(id) {
    const result = await database().prepare('DELETE FROM mcp_grants WHERE id = ?').bind(id).run();
    return result.meta.changes === 1;
  },
  async grants(now) {
    const { results } = await database()
      .prepare(
        `SELECT ${grantColumns} FROM mcp_grants WHERE refresh_expires_at > ? ORDER BY created_at DESC`,
      )
      .bind(now)
      .all();
    return results.map((row) => grantSchema.parse(row));
  },
};
