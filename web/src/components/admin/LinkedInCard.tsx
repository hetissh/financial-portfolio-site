// The LinkedIn card on Admin management: the site switch, and the connected member.
'use client';
import { useEffect, useState } from 'react';
import type { AdminId } from '@/lib/admin/auth-store';
import { responseMessage } from '@/lib/admin/client-response';
import { LinkedInPostStatus } from './LinkedInPostStatus';
import {
  linkedinOutcomes,
  linkedinStatusSchema,
  type LinkedInOutcome,
  type LinkedInPost,
  type LinkedInStatus,
} from '@/lib/linkedin/status';
import styles from './admin.module.css';

type Message = { tone: 'ok' | 'error'; text: string };

const api = '/admin/api/integrations/linkedin';
const unavailable = 'The server is unavailable. Please try again.';

/** '3 Dec 2026' in UTC with a fixed locale, so the server and browser render the same text. */
const expiryDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/**
 * Off by default. Turning it on only reveals Connect; nothing contacts LinkedIn until an admin
 * uses it. Either admin may flip the switch or reconnect, but only the admin who connected can
 * disconnect. `initial` is null when the status could not be read (for example before the D1
 * migrations are applied), so the rest of the page keeps working.
 */
export function LinkedInCard({
  initial,
  currentId,
  connectedByName,
  outcome,
  attention = [],
}: {
  initial: LinkedInStatus | null;
  currentId: AdminId;
  connectedByName?: string;
  outcome?: LinkedInOutcome;
  /** Posts that failed or are still up although their note is not. */
  attention?: LinkedInPost[];
}) {
  const [problems, setProblems] = useState(attention);
  const [status, setStatus] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | undefined>(outcome && linkedinOutcomes[outcome]);

  // Drop the one-off outcome from the address, so a reload does not announce it again.
  useEffect(() => {
    if (outcome) window.history.replaceState(null, '', window.location.pathname);
  }, [outcome]);

  /** Sends one request and returns its JSON, or shows why it failed and returns undefined. */
  async function send(path: string, init: RequestInit) {
    setBusy(true);
    setMessage(undefined);
    try {
      const response = await fetch(`${api}/${path}/`, init);
      const body: unknown = await response.json().catch(() => null);
      if (response.ok) return body as { linkedin?: unknown; url?: unknown } | null;
      setMessage({ tone: 'error', text: responseMessage(body, 'Please try again.') });
    } catch {
      setMessage({ tone: 'error', text: unavailable });
    } finally {
      setBusy(false);
    }
  }

  async function update(path: string, init: RequestInit, done: string) {
    const body = await send(path, init);
    if (body === undefined) return;
    const next = linkedinStatusSchema.safeParse(body?.linkedin);
    if (next.success) setStatus(next.data);
    setMessage(next.success ? { tone: 'ok', text: done } : { tone: 'error', text: unavailable });
  }

  async function connect() {
    const body = await send('start', { method: 'POST' });
    if (body === undefined) return;
    // Only ever leave for LinkedIn, whatever the response says.
    if (typeof body?.url === 'string' && body.url.startsWith('https://www.linkedin.com/'))
      window.location.assign(body.url);
    else setMessage({ tone: 'error', text: unavailable });
  }

  const toggle = (enabled: boolean) =>
    update(
      'settings',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      },
      enabled ? 'LinkedIn is turned on.' : 'LinkedIn is turned off.',
    );

  function disconnect() {
    if (
      window.confirm(
        'Disconnect LinkedIn? The saved access is deleted. Existing LinkedIn posts stay up.',
      )
    )
      void update('disconnect', { method: 'POST' }, 'LinkedIn disconnected.');
  }

  return (
    <section
      className={`${styles.panel} ${styles.hpCard} ${styles.amCard}`}
      aria-labelledby="linkedin-heading"
    >
      <h2 id="linkedin-heading" className={styles.hpLegendTitle}>
        LinkedIn
      </h2>
      {status ? (
        <ul className={`${styles.rowList} ${styles.amList}`}>
          <li>
            <div className={styles.amText}>
              <strong>LinkedIn is {status.enabled ? 'on' : 'off'}</strong>
              <span className={styles.amMeta}>
                {status.enabled
                  ? 'Turning it off keeps the saved connection. To delete it, disconnect first.'
                  : 'While it is off, the site never contacts LinkedIn.'}
              </span>
            </div>
            <div className={styles.amActions}>
              <button
                type="button"
                className={status.enabled ? styles.dangerLink : styles.textLink}
                disabled={busy}
                onClick={() => void toggle(!status.enabled)}
              >
                Turn {status.enabled ? 'off' : 'on'}
                <span className={styles.srOnly}> LinkedIn</span>
              </button>
            </div>
          </li>
          {status.enabled && (
            <li>
              <ConnectedMember
                status={status}
                currentId={currentId}
                connectedByName={connectedByName}
              />
              {status.configured && (
                <div className={styles.amActions}>
                  <button
                    type="button"
                    className={styles.textLink}
                    disabled={busy}
                    onClick={() => void connect()}
                  >
                    {status.connection ? 'Reconnect' : 'Connect'}
                    <span className={styles.srOnly}> LinkedIn</span>
                  </button>
                  {status.connection?.connectedBy === currentId && (
                    <button
                      type="button"
                      className={styles.dangerLink}
                      disabled={busy}
                      onClick={disconnect}
                    >
                      Disconnect<span className={styles.srOnly}> LinkedIn</span>
                    </button>
                  )}
                </div>
              )}
            </li>
          )}
        </ul>
      ) : (
        <p className={styles.hpNote}>
          LinkedIn settings could not be loaded. The database may need its latest update.
        </p>
      )}
      {status?.enabled && !status.configured && (
        <p className={styles.hpNote}>
          The LinkedIn app is not set up on the server yet, so an account cannot be connected.
        </p>
      )}
      {status?.enabled && problems.length > 0 && (
        <>
          <h3 className={styles.hpSubheading}>Posts that need attention</h3>
          <ul className={`${styles.rowList} ${styles.amList}`}>
            {problems.map((post) => (
              <li key={post.noteId}>
                <div className={styles.amText}>
                  <strong>{post.title}</strong>
                  <LinkedInPostStatus
                    post={post}
                    onChange={(next) =>
                      setProblems((current) =>
                        current.flatMap((item) =>
                          item.noteId !== next.noteId
                            ? [item]
                            : next.message
                              ? [{ ...next, title: next.title || item.title }]
                              : [],
                        ),
                      )
                    }
                  />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {/* Both regions stay mounted so a new message is announced when it appears. */}
      <div role="status">
        {message?.tone === 'ok' && <p className={styles.amMessage}>{message.text}</p>}
      </div>
      <div role="alert">
        {message?.tone === 'error' && <p className={styles.amMessage}>{message.text}</p>}
      </div>
      <p className={styles.amFoot}>
        Connecting does not post anything. Choose Post to LinkedIn in a note to share it when it is
        published.
      </p>
    </section>
  );
}

function ConnectedMember({
  status: { connection },
  currentId,
  connectedByName,
}: {
  status: LinkedInStatus;
  currentId: AdminId;
  connectedByName?: string;
}) {
  if (!connection)
    return (
      <div className={styles.amText}>
        <strong>No account connected</strong>
        <span className={styles.amMeta}>
          Connect the LinkedIn profile that will share your research notes.
        </span>
      </div>
    );
  const date = expiryDate.format(new Date(connection.expiresAt));
  const byOther = connection.connectedBy !== currentId && connectedByName;
  return (
    <div className={styles.amText}>
      <strong>{connection.memberName}</strong>
      <span className={styles.amMeta}>
        {connection.expired ? `Access expired ${date}` : `Connected until ${date}`}
        {byOther && `, connected by ${connectedByName}`}
      </span>
    </div>
  );
}
