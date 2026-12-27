// Stores connected agents for the local admin in a private JSON file beside the admin accounts.
// Each operation reads and writes synchronously, so requests in the one server cannot interleave.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { authFile } from '@/lib/admin/auth-store';
import {
  clientSchema,
  codeSchema,
  grantSchema,
  MAX_IDLE_CLIENTS,
  type AgentStore,
} from './records';

const stateSchema = z.object({
  clients: z.array(clientSchema),
  codes: z.array(codeSchema),
  grants: z.array(grantSchema),
});
type State = z.infer<typeof stateSchema>;

const agentsFile = () =>
  path.join(/* turbopackIgnore: true */ path.dirname(authFile()), 'agents.json');

function read(): State {
  const file = agentsFile();
  if (!fs.existsSync(/* turbopackIgnore: true */ file))
    return { clients: [], codes: [], grants: [] };
  return stateSchema.parse(JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ file, 'utf8')));
}

function write(state: State) {
  const file = agentsFile();
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    fs.renameSync(temporary, file);
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}

export const fileAgentStore: AgentStore = {
  async addClient(client) {
    const state = read();
    const inUse = new Set(state.grants.map((grant) => grant.clientId));
    const idle = state.clients.filter((entry) => !inUse.has(entry.id));
    const evicted = new Set(
      idle.slice(0, Math.max(0, idle.length - MAX_IDLE_CLIENTS + 1)).map((entry) => entry.id),
    );
    state.clients = [...state.clients.filter((entry) => !evicted.has(entry.id)), client];
    write(state);
  },
  async client(id) {
    return read().clients.find((entry) => entry.id === id);
  },
  async addCode(code) {
    const state = read();
    state.codes = [...state.codes.filter((entry) => entry.expiresAt > Date.now()), code];
    write(state);
  },
  async takeCode(hash) {
    const state = read();
    const code = state.codes.find((entry) => entry.hash === hash);
    if (!code) return;
    state.codes = state.codes.filter((entry) => entry !== code);
    write(state);
    return code;
  },
  async addGrant(grant) {
    const state = read();
    state.grants = state.grants.filter(
      (entry) =>
        entry.refreshExpiresAt > Date.now() &&
        !(entry.clientId === grant.clientId && entry.adminId === grant.adminId),
    );
    state.grants.push(grant);
    write(state);
  },
  async grantByAccess(hash) {
    return read().grants.find((entry) => entry.accessHash === hash);
  },
  async grantByRefresh(hash) {
    return read().grants.find(
      (entry) => entry.refreshHash === hash || entry.previousRefreshHash === hash,
    );
  },
  async rotateGrant(refreshHash, next) {
    const state = read();
    const grant = state.grants.find((entry) => entry.refreshHash === refreshHash);
    if (!grant) return false;
    Object.assign(grant, next, { previousRefreshHash: refreshHash });
    write(state);
    return true;
  },
  async markUsed(id, at) {
    const state = read();
    const grant = state.grants.find((entry) => entry.id === id);
    if (!grant) return;
    grant.lastUsedAt = at;
    write(state);
  },
  async removeGrant(id) {
    const state = read();
    const kept = state.grants.filter((entry) => entry.id !== id);
    if (kept.length === state.grants.length) return false;
    write({ ...state, grants: kept });
    return true;
  },
  async grants(now) {
    return read()
      .grants.filter((entry) => entry.refreshExpiresAt > now)
      .sort((a, b) => b.createdAt - a.createdAt);
  },
};
