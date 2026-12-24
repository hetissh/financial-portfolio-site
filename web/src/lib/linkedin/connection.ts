// Stores the site's LinkedIn opt-in and its single connected member in D1.
import { z } from 'zod';
import type { AdminId } from '@/lib/admin/auth-store';
import { database } from '@/lib/cloud/bindings';
import { linkedinConfig } from './config';
import type { exchangeLinkedInCode } from './oauth';
import type { LinkedInAccess } from './posts-api';
import type { LinkedInStatus } from './status';

const sealFormat = 'v1';

function importKey(tokenKey: string) {
  return crypto.subtle.importKey('raw', Buffer.from(tokenKey, 'base64'), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
}

// Binding the member to the ciphertext stops a stored token being moved to another member.
const boundTo = (memberUrn: string) => new TextEncoder().encode(memberUrn);

/** Encrypts the member's token for storage, using a key that only the Worker holds. */
export async function sealToken(tokenKey: string, memberUrn: string, token: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: boundTo(memberUrn) },
    await importKey(tokenKey),
    new TextEncoder().encode(token),
  );
  const parts = [iv, new Uint8Array(sealed)].map((part) => Buffer.from(part).toString('base64'));
  return [sealFormat, ...parts].join('.');
}

/** Throws if the key, the member or the stored value does not match what was sealed. */
export async function openToken(tokenKey: string, memberUrn: string, sealed: string) {
  const [format, iv, data] = sealed.split('.');
  if (format !== sealFormat || !iv || !data) throw new Error('Unknown LinkedIn token format.');
  const token = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: Buffer.from(iv, 'base64'), additionalData: boundTo(memberUrn) },
    await importKey(tokenKey),
    Buffer.from(data, 'base64'),
  );
  return new TextDecoder().decode(token);
}

const settingsSchema = z.object({ enabled: z.union([z.literal(0), z.literal(1)]) });
const connectionSchema = z.object({
  member_name: z.string(),
  expires_at: z.iso.datetime(),
  connected_by: z.string(),
});

export async function linkedinEnabled() {
  const row = await database()
    .prepare('SELECT enabled FROM linkedin_settings WHERE id = 1')
    .first();
  return settingsSchema.parse(row).enabled === 1;
}

export async function readLinkedInStatus(now = Date.now()): Promise<LinkedInStatus> {
  const enabled = await linkedinEnabled();
  const row = await database()
    .prepare('SELECT member_name, expires_at, connected_by FROM linkedin_connection WHERE id = 1')
    .first();
  const saved = row && connectionSchema.parse(row);
  return {
    enabled,
    configured: Boolean(linkedinConfig()),
    connection: saved && {
      memberName: saved.member_name,
      connectedBy: saved.connected_by,
      expiresAt: saved.expires_at,
      expired: Date.parse(saved.expires_at) <= now,
    },
  };
}

/** Switching off keeps the saved connection but makes it unusable until it is switched on again. */
export async function setLinkedInEnabled(enabled: boolean) {
  const result = await database()
    .prepare('UPDATE linkedin_settings SET enabled = ? WHERE id = 1')
    .bind(enabled ? 1 : 0)
    .run();
  // D1 also counts rows changed by the trigger that clears pending sign-ins.
  if (result.meta.changes < 1) throw new Error('The LinkedIn settings row is missing.');
}

/**
 * Saves the member, replacing any earlier one. Returns false when the integration was switched
 * off while LinkedIn was answering, in which case nothing is stored.
 */
export async function saveLinkedInConnection(
  adminId: AdminId,
  tokenKey: string,
  member: Awaited<ReturnType<typeof exchangeLinkedInCode>>,
) {
  const sealed = await sealToken(tokenKey, member.memberUrn, member.accessToken);
  const result = await database()
    .prepare(
      `INSERT INTO linkedin_connection
         (id, member_urn, member_name, sealed_token, expires_at, connected_by)
       SELECT 1, ?, ?, ?, ?, ? FROM linkedin_settings WHERE id = 1 AND enabled = 1
       ON CONFLICT (id) DO UPDATE SET
         member_urn = excluded.member_urn, member_name = excluded.member_name,
         sealed_token = excluded.sealed_token, expires_at = excluded.expires_at,
         connected_by = excluded.connected_by, connected_at = excluded.connected_at`,
    )
    .bind(member.memberUrn, member.memberName, sealed, member.expiresAt, adminId)
    .run();
  return result.meta.changes === 1;
}

/** The connected member's access for posting, or undefined when someone must reconnect first. */
export async function linkedinAccess(now = Date.now()): Promise<LinkedInAccess | undefined> {
  const config = linkedinConfig();
  const row = await database()
    .prepare('SELECT member_urn, sealed_token, expires_at FROM linkedin_connection WHERE id = 1')
    .first<{ member_urn: string; sealed_token: string; expires_at: string }>();
  if (!config || !row || Date.parse(row.expires_at) <= now) return;
  try {
    const accessToken = await openToken(config.tokenKey, row.member_urn, row.sealed_token);
    return { memberUrn: row.member_urn, accessToken };
  } catch (error) {
    // The usual cause is a changed LINKEDIN_TOKEN_KEY; reconnecting stores a readable token.
    console.error('The saved LinkedIn access could not be read:', error);
  }
}

/** LinkedIn can end access early (for example when the member removes the app). */
export async function expireLinkedInConnection(memberUrn: string, now = Date.now()) {
  await database()
    .prepare('UPDATE linkedin_connection SET expires_at = ? WHERE id = 1 AND member_urn = ?')
    .bind(new Date(now).toISOString(), memberUrn)
    .run();
}

/** Deletes the stored token. Only the admin who connected may do it; returns whether it did. */
export async function deleteLinkedInConnection(adminId: AdminId) {
  const result = await database()
    .prepare('DELETE FROM linkedin_connection WHERE id = 1 AND connected_by = ?')
    .bind(adminId)
    .run();
  return result.meta.changes === 1;
}
