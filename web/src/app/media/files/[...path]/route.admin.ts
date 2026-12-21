// Serves manually published downloads from the public R2 bucket until it has a custom domain.
// Only objects in the public bucket are reachable; private uploads use their own routes.
import { publicBucket } from '@/lib/cloud/bindings';
import { cloudMode } from '@/lib/cloud/assets';
import { checkedPublicKey } from '@/lib/cloud/storage';

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (!cloudMode()) return new Response('Not found', { status: 404 });
  let key: string;
  try {
    key = checkedPublicKey((await params).path.join('/'));
  } catch {
    return new Response('Not found', { status: 404 });
  }
  const object = await publicBucket().get(key);
  if (!object) return new Response('Not found', { status: 404 });
  return new Response(object.body, {
    headers: {
      'Content-Type': object.httpMetadata?.contentType ?? 'application/octet-stream',
      'Content-Length': String(object.size),
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      // Downloads must not render as same-origin documents (for example, uploaded HTML or SVG).
      'Content-Disposition': `attachment; filename="${key.split('/').at(-1)}"`,
    },
  });
}
