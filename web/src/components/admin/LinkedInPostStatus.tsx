// Shows one note's LinkedIn post with its link and, when something went wrong, the way forward.
'use client';
import { useState } from 'react';
import { responseMessage } from '@/lib/admin/client-response';
import { linkedinPostSchema, type LinkedInPost } from '@/lib/linkedin/status';
import styles from './admin.module.css';

const labels: Record<LinkedInPost['state'], string> = {
  none: 'Not on LinkedIn.',
  posting: 'Being posted to LinkedIn. Reload in a minute.',
  posted: 'On LinkedIn.',
  failed: 'Not posted to LinkedIn.',
  unknown: 'This may be on LinkedIn.',
};

/** Used by the research editor and by the list of problems on Admin management. */
export function LinkedInPostStatus({
  post,
  onChange,
}: {
  post: LinkedInPost;
  onChange: (post: LinkedInPost) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const name = <span className={styles.srOnly}> for {post.title || 'this note'}</span>;

  async function send(action: 'retry' | 'again') {
    setBusy(true);
    setFailure(undefined);
    try {
      const response = await fetch('/admin/api/integrations/linkedin/post/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteId: post.noteId, action }),
      });
      const body: unknown = await response.json().catch(() => null);
      const next = linkedinPostSchema.safeParse((body as { post?: unknown } | null)?.post);
      if (response.ok && next.success) onChange(next.data);
      else setFailure(responseMessage(body, 'Please try again.'));
    } catch {
      setFailure('The server is unavailable. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <p className={styles.hint} role="status">
        {labels[post.state]} {failure ?? post.message}
      </p>
      <div className={styles.amActions}>
        {post.url && (
          <a className={styles.textLink} href={post.url} target="_blank" rel="noreferrer">
            View on LinkedIn{name}
          </a>
        )}
        {post.state === 'unknown' ? (
          <button
            type="button"
            className={styles.textLink}
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  'Have you checked that the post is not on LinkedIn? If the note is published and set to post, it is posted again now.',
                )
              )
                void send('again');
            }}
          >
            It is not on LinkedIn{name}
          </button>
        ) : (
          post.message &&
          post.noteId && (
            <button
              type="button"
              className={styles.textLink}
              disabled={busy}
              onClick={() => void send('retry')}
            >
              Try again{name}
            </button>
          )
        )}
      </div>
    </div>
  );
}
