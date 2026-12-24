// Runs the LinkedIn OAuth state migration and one-time consumption against SQLite.
import { readFileSync } from 'node:fs';
import { beforeEach, expect, it, vi } from 'vitest';
import { createD1 } from './d1-fake';
import { consumeLinkedInState, issueLinkedInState } from '../../src/lib/linkedin/oauth-state';

const binding = vi.hoisted(() => ({ store: undefined as ReturnType<typeof createD1> | undefined }));
vi.mock('../../src/lib/cloud/bindings', () => ({ database: () => binding.store!.db }));

const admin = { id: 'admin-1', authVersion: 1 } as const;
const enable = () => binding.store!.sqlite.exec('UPDATE linkedin_settings SET enabled = 1');

beforeEach(() => {
  binding.store?.sqlite.close();
  binding.store = createD1();
  binding.store.sqlite.exec(readFileSync('cloudflare/migrations/0002_linkedin_oauth.sql', 'utf8'));
});

it('issues no state before site opt-in and rejects callbacks while opted out', async () => {
  await expect(issueLinkedInState(admin, 0)).resolves.toBeUndefined();
  enable();
  const { state, browserProof } = (await issueLinkedInState(admin, 0))!;
  binding.store!.sqlite.exec('UPDATE linkedin_settings SET enabled = 0');
  await expect(consumeLinkedInState(admin, state, browserProof, 1)).resolves.toBe(false);
  enable();
  await expect(consumeLinkedInState(admin, state, browserProof, 1)).resolves.toBe(false);
});

it('requires the initiating admin and browser and consumes state only once', async () => {
  enable();
  const { state, browserProof } = (await issueLinkedInState(admin, 0))!;
  await expect(
    consumeLinkedInState({ id: 'admin-2', authVersion: 1 }, state, browserProof, 1),
  ).resolves.toBe(false);
  await expect(consumeLinkedInState(admin, state, 'f'.repeat(64), 1)).resolves.toBe(false);
  await expect(
    consumeLinkedInState({ ...admin, authVersion: 2 }, state, browserProof, 1),
  ).resolves.toBe(false);
  expect(
    (
      await Promise.all([
        consumeLinkedInState(admin, state, browserProof, 1),
        consumeLinkedInState(admin, state, browserProof, 1),
      ])
    ).sort(),
  ).toEqual([false, true]);
});

it('rejects expired state and clears it when a new flow starts', async () => {
  enable();
  const { state, browserProof } = (await issueLinkedInState(admin, 0))!;
  await expect(consumeLinkedInState(admin, state, browserProof, 600_000)).resolves.toBe(false);
  await issueLinkedInState(admin, 600_000);
  expect(
    binding.store!.sqlite.prepare('SELECT expires_at FROM linkedin_oauth_state').all(),
  ).toEqual([{ expires_at: 1_200_000 }]);
});
