// Stores managed uploads in the private R2 bucket and reads them on trusted server routes.
import { privateBucket, publicBucket } from './bindings';

const validKey = /^(images|workbooks|resumes|certifications)\/[a-zA-Z0-9_.-]+$/;
const validPublicKey = /^[a-zA-Z0-9_./-]+$/;

function checkedKey(key: string) {
  if (!validKey.test(key) || key.includes('..')) throw new Error('Invalid storage object key.');
  return key;
}

export function checkedPublicKey(key: string) {
  if (!validPublicKey.test(key) || key.startsWith('/') || key.split('/').includes('..'))
    throw new Error('Invalid public storage object key.');
  return key;
}

// Keys contain random UUIDs, so an unconditional put cannot overwrite another upload.
export async function uploadPrivate(key: string, bytes: Uint8Array, contentType: string) {
  try {
    await privateBucket().put(checkedKey(key), bytes, {
      httpMetadata: { contentType, cacheControl: 'no-store' },
    });
  } catch (error) {
    throw new Error(`Unable to store ${key}.`, { cause: error });
  }
}

export async function removePrivate(keys: string[]) {
  if (!keys.length) return;
  try {
    await privateBucket().delete(keys.map(checkedKey));
  } catch (error) {
    throw new Error('Unable to clean up an incomplete upload.', { cause: error });
  }
}

export async function downloadPrivate(key: string): Promise<Buffer | undefined> {
  const object = await privateBucket().get(checkedKey(key));
  if (!object) return;
  return Buffer.from(await object.arrayBuffer());
}

export async function privateObjectExists(key: string) {
  return Boolean(await privateBucket().head(checkedKey(key)));
}

export async function publicObjectExists(key: string) {
  return Boolean(await publicBucket().head(checkedPublicKey(key)));
}
