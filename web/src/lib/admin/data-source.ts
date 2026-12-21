// Selects the local or Cloudflare D1/R2 content store for the combined admin server.
import {
  createResearch,
  readAdminContent,
  reorderResearch,
  saveProfile,
  trashResearch,
  updateResearch,
} from './store';
import {
  createCloudResearch,
  readCloudAdminContent,
  reorderCloudResearch,
  saveCloudProfile,
  trashCloudResearch,
  updateCloudResearch,
} from '@/lib/cloud/cloud-store';
import { runtimeSetting } from '@/lib/runtime-env';

const cloud = () => runtimeSetting('PORTFOLIO_DATA_SOURCE') === 'cloudflare';

export async function adminContent() {
  return cloud() ? readCloudAdminContent() : readAdminContent();
}

export async function adminSaveProfile(input: unknown, expectedVersion: string) {
  return cloud()
    ? saveCloudProfile(input, expectedVersion)
    : saveProfile(input, { expectedVersion });
}

export async function adminCreateResearch(input: unknown) {
  return cloud() ? createCloudResearch(input) : createResearch(input);
}

export async function adminUpdateResearch(id: string, input: unknown, expectedVersion: string) {
  return cloud()
    ? updateCloudResearch(id, input, expectedVersion)
    : updateResearch(id, input, { expectedVersion });
}

export async function adminTrashResearch(
  id: string,
  expectedVersion: string,
  removedBy: 'admin-1' | 'admin-2',
) {
  return cloud()
    ? trashCloudResearch(id, expectedVersion, removedBy)
    : trashResearch(id, { expectedVersion });
}

export async function adminReorderResearch(input: unknown, expectedVersion: string) {
  return cloud()
    ? reorderCloudResearch(input, expectedVersion)
    : reorderResearch(input, { expectedVersion });
}
