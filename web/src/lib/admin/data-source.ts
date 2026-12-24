// Selects the local or Cloudflare D1/R2 content store for the combined admin server.
import {
  createResearch,
  readAdminContent,
  reorderResearch,
  saveProfile,
  setHomePage,
  trashResearch,
  updateResearch,
} from './store';
import {
  createCloudResearch,
  readCloudAdminContent,
  reorderCloudResearch,
  saveCloudProfile,
  setCloudHomePage,
  trashCloudResearch,
  updateCloudResearch,
} from '@/lib/cloud/cloud-store';
import { syncLinkedInPost } from '@/lib/linkedin/publication';
import { cache } from 'react';
import { runtimeSetting } from '@/lib/runtime-env';

const cloud = () => runtimeSetting('PORTFOLIO_DATA_SOURCE') === 'cloudflare';

/**
 * Reads the whole admin content set. Memoised per server request with React `cache()`: the admin
 * layout (header brand) and the page below it both call this, and the second call reuses the
 * first read instead of reading the files or D1 again. Outside a React server render (route
 * handlers, tests) `cache()` does not memoise, so writes are always followed by fresh reads.
 */
export const adminContent = cache(async () =>
  cloud() ? readCloudAdminContent() : readAdminContent(),
);

export async function adminSaveProfile(input: unknown, expectedVersion: string) {
  return cloud()
    ? saveCloudProfile(input, expectedVersion)
    : saveProfile(input, { expectedVersion });
}

/** Brings the note's LinkedIn post in line with a finished save; it cannot fail that save. */
async function withLinkedIn<T extends object>(noteId: string, saved: T) {
  return { ...saved, linkedinPost: await syncLinkedInPost(noteId) };
}

export async function adminCreateResearch(input: unknown) {
  if (!cloud()) return createResearch(input);
  const saved = await createCloudResearch(input);
  return withLinkedIn(saved.id, saved);
}

export async function adminUpdateResearch(id: string, input: unknown, expectedVersion: string) {
  if (!cloud()) return updateResearch(id, input, { expectedVersion });
  return withLinkedIn(id, await updateCloudResearch(id, input, expectedVersion));
}

export async function adminTrashResearch(
  id: string,
  expectedVersion: string,
  removedBy: 'admin-1' | 'admin-2',
) {
  if (!cloud()) return trashResearch(id, { expectedVersion });
  return withLinkedIn(id, await trashCloudResearch(id, expectedVersion, removedBy));
}

export async function adminReorderResearch(input: unknown, expectedVersion: string) {
  return cloud()
    ? reorderCloudResearch(input, expectedVersion)
    : reorderResearch(input, { expectedVersion });
}

/** Ticks or unticks one note for the home page (overview), guarded by the collection version. */
export async function adminSetHomePage(input: unknown, expectedVersion: string) {
  return cloud()
    ? setCloudHomePage(input, expectedVersion)
    : setHomePage(input, { expectedVersion });
}
