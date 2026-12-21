// Maps a Cloudflare Access identity to one of the two fixed admin slots stored in D1.
// Access decides who may reach the admin; this slot check still lets an admin be disabled
// in the app without editing the Access policy.
import { z } from 'zod';
import {
  AuthConflictError,
  AuthInputError,
  type AdminId,
  type PublicAdmin,
} from '@/lib/admin/auth-store';
import { verifiedAccessEmail } from './access';
import { database } from './bindings';

const LAST_LOGIN_RESOLUTION_MS = 60 * 60_000;
const timestamp = z.string().min(1);
const slotSchema = z.object({
  id: z.enum(['admin-1', 'admin-2']),
  email: z.email().nullable(),
  name: z.string().min(1).max(100),
  status: z.enum(['active', 'disabled']),
  version: z.number().int().positive(),
  created_at: timestamp,
  updated_at: timestamp,
  last_login_at: timestamp.nullable(),
});
type Slot = z.infer<typeof slotSchema>;

function publicAdmin(slot: Slot): PublicAdmin {
  return {
    id: slot.id,
    name: slot.name,
    email: slot.email ?? '',
    status: slot.status,
    authVersion: slot.version,
    createdAt: slot.created_at,
    updatedAt: slot.updated_at,
    lastLoginAt: slot.last_login_at,
  };
}

/** Returns the active admin for a request carrying a valid Access token, otherwise undefined. */
export async function accessAdmin(source: Request | Headers): Promise<PublicAdmin | undefined> {
  const email = await verifiedAccessEmail(source);
  if (!email) return;
  const row = await database()
    .prepare('SELECT * FROM portfolio_admins WHERE email = ?')
    .bind(email)
    .first();
  if (!row) return;
  const slot = slotSchema.parse(row);
  if (slot.status !== 'active') return;
  // Record sign-in activity at most hourly so every admin request is not a database write.
  const lastLogin = slot.last_login_at ? Date.parse(slot.last_login_at) : 0;
  if (Date.now() - lastLogin > LAST_LOGIN_RESOLUTION_MS) {
    const now = new Date().toISOString();
    try {
      await database()
        .prepare('UPDATE portfolio_admins SET last_login_at = ? WHERE id = ?')
        .bind(now, slot.id)
        .run();
      slot.last_login_at = now;
    } catch (error) {
      console.error('Unable to record admin sign-in', error);
    }
  }
  return publicAdmin(slot);
}

export async function cloudPublicAdmins(): Promise<PublicAdmin[]> {
  const result = await database().prepare('SELECT * FROM portfolio_admins ORDER BY id').all();
  if (result.results.length !== 2) throw new Error('Unable to load the two admin slots.');
  return result.results.map((row) => publicAdmin(slotSchema.parse(row)));
}

async function slotById(id: AdminId) {
  const row = await database()
    .prepare('SELECT * FROM portfolio_admins WHERE id = ?')
    .bind(id)
    .first();
  if (!row) throw new Error('Unable to load admin slot.');
  return slotSchema.parse(row);
}

export async function cloudUpdateAdmin(
  currentId: AdminId,
  targetId: AdminId,
  input: { name: string; status: 'active' | 'disabled'; updatedAt: string },
) {
  const slot = await slotById(targetId);
  if (slot.updated_at !== input.updatedAt)
    throw new AuthConflictError('This account changed. Reload before saving.');
  if (currentId === targetId && input.status === 'disabled')
    throw new AuthInputError('You cannot disable your own account.');
  let changes: number;
  try {
    const result = await database()
      .prepare(
        'UPDATE portfolio_admins SET name = ?, status = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?',
      )
      .bind(input.name, input.status, new Date().toISOString(), targetId, slot.version)
      .run();
    changes = result.meta.changes;
  } catch (error) {
    if (error instanceof Error && error.message.includes('last active'))
      throw new AuthInputError('The last active administrator cannot be disabled.');
    throw new Error('Unable to update admin account.', { cause: error });
  }
  if (!changes) throw new AuthConflictError('This account changed. Reload before saving.');
  return cloudPublicAdmins();
}

/** Password, recovery and email-change routes are replaced by Cloudflare Access in cloud mode. */
export function accessManagesSignIn() {
  return Response.json(
    { message: 'Admin sign-in is managed by Cloudflare Access.' },
    { status: 404, headers: { 'Cache-Control': 'no-store' } },
  );
}
