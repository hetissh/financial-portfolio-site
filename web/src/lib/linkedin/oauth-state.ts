// Keeps pending LinkedIn authorization state in D1 and atomically consumes it on callback.
import type { PublicAdmin } from '@/lib/admin/auth-store';
import { database } from '@/lib/cloud/bindings';

type AdminSession = Pick<PublicAdmin, 'id' | 'authVersion'>;
export const linkedinStateLifetimeSeconds = 600;
const noncePattern = /^[a-f0-9]{64}$/;

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function nonce() {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

async function digest(value: string) {
  return hex(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
  );
}

/** A separate browser proof is stored by the route in an HttpOnly callback cookie. */
export async function issueLinkedInState(admin: AdminSession, now = Date.now()) {
  const state = nonce();
  const browserProof = nonce();
  const [stateHash, browserHash] = await Promise.all([digest(state), digest(browserProof)]);
  const db = database();
  const [, created] = await db.batch([
    db.prepare('DELETE FROM linkedin_oauth_state WHERE expires_at <= ?').bind(now),
    db
      .prepare(
        `INSERT INTO linkedin_oauth_state (digest, browser_digest, admin_id, admin_version, expires_at)
       SELECT ?, ?, ?, ?, ? FROM linkedin_settings WHERE id = 1 AND enabled = 1`,
      )
      .bind(
        stateHash,
        browserHash,
        admin.id,
        admin.authVersion,
        now + linkedinStateLifetimeSeconds * 1000,
      ),
  ]);
  if (created.meta.changes === 1) return { state, browserProof };
}

export async function consumeLinkedInState(
  admin: AdminSession,
  state: string,
  browserProof: string,
  now = Date.now(),
) {
  if (!noncePattern.test(state) || !noncePattern.test(browserProof)) return false;
  const [stateHash, browserHash] = await Promise.all([digest(state), digest(browserProof)]);
  // Match and consume in one write so competing callbacks cannot both exchange the code.
  const result = await database()
    .prepare(
      `DELETE FROM linkedin_oauth_state
       WHERE digest = ? AND browser_digest = ? AND admin_id = ? AND admin_version = ?
         AND expires_at > ? AND EXISTS (SELECT 1 FROM linkedin_settings WHERE id = 1 AND enabled = 1)`,
    )
    .bind(stateHash, browserHash, admin.id, admin.authVersion, now)
    .run();
  return result.meta.changes === 1;
}
