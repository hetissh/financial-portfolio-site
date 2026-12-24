// Creates, updates and deletes member posts through LinkedIn's versioned Posts API.
const postsEndpoint = 'https://api.linkedin.com/rest/posts';
// LinkedIn retires versions after about a year; check its migrations page when changing this.
const apiVersion = '202611';
const postUrnPattern = /^urn:li:(?:share|ugcPost):\d{1,32}$/;

export type LinkedInAccess = { memberUrn: string; accessToken: string };
/**
 * What is known after a request. 'unknown' means LinkedIn may have acted on it, so a create must
 * not be repeated without someone checking the profile first.
 */
export type PostResult =
  | { kind: 'done'; postUrn?: string }
  | { kind: 'missing' | 'signed-out' | 'unknown' }
  | { kind: 'refused'; message: string };

/** The Posts API reads these characters as markup, so plain text must escape them. */
export function escapeCommentary(text: string) {
  return text.replace(/[\\|{}@[\]()<>#*_~]/g, '\\$&');
}

async function send(
  access: LinkedInAccess,
  path: string,
  method: 'POST' | 'DELETE',
  body?: unknown,
  restliMethod?: string,
): Promise<{ result: PostResult; headers?: Headers }> {
  let response: Response;
  try {
    response = await fetch(`${postsEndpoint}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${access.accessToken}`,
        'Linkedin-Version': apiVersion,
        'X-Restli-Protocol-Version': '2.0.0',
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(restliMethod && { 'X-RestLi-Method': restliMethod }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      // As in oauth.ts: never carry the token to a redirected address.
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { result: { kind: 'unknown' } };
  }
  const { status, headers } = response;
  if (response.ok) return { result: { kind: 'done' }, headers };
  // LinkedIn's reply can quote the request, so only the status is logged or shown.
  console.error(`LinkedIn answered ${method} post with ${status}.`);
  if (status === 401) return { result: { kind: 'signed-out' } };
  if (status === 404 || status === 410) return { result: { kind: 'missing' } };
  if (status === 408 || status >= 500) return { result: { kind: 'unknown' } };
  const message =
    status === 429
      ? 'LinkedIn’s daily limit was reached. Try again tomorrow.'
      : status === 403
        ? 'LinkedIn did not allow this. The LinkedIn app may not have permission for it.'
        : `LinkedIn refused the request (${status}).`;
  return { result: { kind: 'refused', message } };
}

export async function createPost(
  access: LinkedInAccess,
  post: { caption: string; link: string; title: string; summary: string },
): Promise<PostResult> {
  const { result, headers } = await send(access, '', 'POST', {
    author: access.memberUrn,
    commentary: escapeCommentary(post.caption),
    visibility: 'PUBLIC',
    distribution: {
      feedDistribution: 'MAIN_FEED',
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    // This API does not read the page's own preview, so the title and summary are sent.
    content: { article: { source: post.link, title: post.title, description: post.summary } },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  });
  if (result.kind === 'missing')
    return { kind: 'refused', message: 'LinkedIn refused the request (404).' };
  if (result.kind !== 'done') return result;
  const postUrn = headers?.get('x-restli-id') ?? '';
  // Accepted, but without its ID the post could never be updated or deleted from here.
  return postUrnPattern.test(postUrn) ? { kind: 'done', postUrn } : { kind: 'unknown' };
}

/** Only the caption can change; LinkedIn keeps the link, title and summary it was given. */
export async function updatePost(access: LinkedInAccess, postUrn: string, caption: string) {
  const { result } = await send(
    access,
    `/${encodeURIComponent(postUrn)}`,
    'POST',
    { patch: { $set: { commentary: escapeCommentary(caption) } } },
    'PARTIAL_UPDATE',
  );
  return result;
}

export async function deletePost(access: LinkedInAccess, postUrn: string) {
  const { result } = await send(
    access,
    `/${encodeURIComponent(postUrn)}`,
    'DELETE',
    undefined,
    'DELETE',
  );
  return result;
}
