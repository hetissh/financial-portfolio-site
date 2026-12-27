// Checks every admin content write for an active session, matching Origin, and bounded input.
import { ContentValidationError, RecordNotFoundError, VersionConflictError } from './store';
import { requireAdminRequestAsync, sameOrigin } from './auth';
import { revalidatePath } from 'next/cache';

export async function rejectUnsafeRequest(request: Request): Promise<Response | undefined> {
  const unauthorized = await requireAdminRequestAsync(request);
  if (unauthorized) return unauthorized;
  if (!sameOrigin(request))
    return Response.json({ message: 'Cross-origin request blocked.' }, { status: 403 });
  if (
    request.method !== 'DELETE' &&
    !request.headers.get('content-type')?.startsWith('application/json')
  ) {
    return Response.json({ message: 'Send JSON.' }, { status: 415 });
  }
}

/** Runs a guarded admin write and converts store errors into JSON responses. */
export function requireVersion(request: Request) {
  const value = request.headers.get('if-match');
  if (!value || !/^"[a-f0-9]{64}"$/.test(value)) throw new VersionConflictError();
  return value.slice(1, -1);
}
/** Reads a request body, stopping at `maximum` bytes even without a Content-Length. */
export async function boundedText(request: Request, maximum: number) {
  if (Number(request.headers.get('content-length')) > maximum)
    throw new RangeError('Request too large');
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError('Missing body');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maximum) {
        await reader.cancel();
        throw new RangeError('Request too large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString('utf8');
}
async function boundedJson(request: Request) {
  return JSON.parse(await boundedText(request, 1024 * 1024));
}
/** A server build prerenders visitor pages; invalidate them after a successful edit. */
export function refreshVisitorPages() {
  if (process.env.NODE_ENV !== 'production') return;
  revalidatePath('/');
  revalidatePath('/research');
  revalidatePath('/research/[slug]', 'page');
}
export async function handleWrite(request: Request, write: (body: unknown) => unknown) {
  const rejected = await rejectUnsafeRequest(request);
  if (rejected) return rejected;
  try {
    const body = request.method === 'DELETE' ? undefined : await boundedJson(request);
    const record = await write(body);
    refreshVisitorPages();
    return Response.json({ record });
  } catch (error) {
    if (error instanceof ContentValidationError)
      return Response.json(
        { message: 'Fix the highlighted fields.', issues: error.issues },
        { status: 422 },
      );
    if (error instanceof RecordNotFoundError)
      return Response.json({ message: error.message }, { status: 404 });
    if (error instanceof VersionConflictError)
      return Response.json({ message: error.message }, { status: 409 });
    if (error instanceof RangeError)
      return Response.json(
        { message: 'Content is too large. Keep each save under 1 MB.' },
        { status: 413 },
      );
    if (error instanceof SyntaxError)
      return Response.json({ message: 'Invalid JSON.' }, { status: 400 });
    console.error(error);
    return Response.json({ message: 'Could not save. Please try again.' }, { status: 500 });
  }
}
