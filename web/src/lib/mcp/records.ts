// Defines what is stored about connected agents, shared by the local file and D1 stores.
import { z } from 'zod';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const time = z.number().int().nonnegative();
const adminId = z.enum(['admin-1', 'admin-2']);

/** An app that registered itself. Registering gives no access; an admin must still approve it. */
export const clientSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  redirectUris: z.array(z.string()).min(1),
  createdAt: time,
});
/** A single-use authorization code, bound to the approval it came from. */
export const codeSchema = z.object({
  hash,
  clientId: z.string(),
  adminId,
  adminVersion: z.number().int().positive(),
  redirectUri: z.string(),
  challenge: z.string(),
  expiresAt: time,
});
/** One admin's approval of one agent, holding its current access and refresh token hashes. */
export const grantSchema = z.object({
  id: z.uuid(),
  clientId: z.string(),
  clientName: z.string(),
  adminId,
  adminVersion: z.number().int().positive(),
  accessHash: hash,
  accessExpiresAt: time,
  refreshHash: hash,
  refreshExpiresAt: time,
  previousRefreshHash: hash.nullable(),
  rotatedAt: time,
  createdAt: time,
  lastUsedAt: time.nullable(),
});

export type AgentClient = z.infer<typeof clientSchema>;
export type AgentCode = z.infer<typeof codeSchema>;
export type AgentGrant = z.infer<typeof grantSchema>;
export type RotatedTokens = Pick<
  AgentGrant,
  'accessHash' | 'accessExpiresAt' | 'refreshHash' | 'refreshExpiresAt' | 'rotatedAt'
>;

/** Anyone may register an app, so idle registrations are limited and the oldest go first. */
export const MAX_IDLE_CLIENTS = 500;

export interface AgentStore {
  addClient(client: AgentClient): Promise<void>;
  client(id: string): Promise<AgentClient | undefined>;
  addCode(code: AgentCode): Promise<void>;
  /** Returns and deletes the code in one step, so it can only be used once. */
  takeCode(hash: string): Promise<AgentCode | undefined>;
  /** Saves a grant, replacing the same admin's earlier grant to the same client. */
  addGrant(grant: AgentGrant): Promise<void>;
  grantByAccess(hash: string): Promise<AgentGrant | undefined>;
  /** Also finds a grant by the refresh token it used last, so that reuse can be detected. */
  grantByRefresh(hash: string): Promise<AgentGrant | undefined>;
  /** Swaps the tokens only if `refreshHash` is still current; returns whether it was. */
  rotateGrant(refreshHash: string, next: RotatedTokens): Promise<boolean>;
  markUsed(id: string, at: number): Promise<void>;
  removeGrant(id: string): Promise<boolean>;
  /** Unexpired grants, newest first. */
  grants(now: number): Promise<AgentGrant[]>;
}
