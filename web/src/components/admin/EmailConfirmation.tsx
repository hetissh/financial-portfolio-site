// Confirms a delivered email-change token after the visitor clicks its link.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import styles from './admin.module.css';

type Outcome = { text: string; ok: boolean };

/**
 * Renders inside SignInShell with the same column as the sign-in form. The result is announced
 * in one role=status message whatever the outcome; `ok` only picks the success or error tone.
 */
export function EmailConfirmation({ token }: { token?: string }) {
  const [message, setMessage] = useState<Outcome | null>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (token) window.history.replaceState(null, '', '/confirm-email/');
  }, [token]);
  async function confirm() {
    if (!token || pending) return;
    setPending(true);
    try {
      const response = await fetch('/api/admin-auth/confirm-email/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const result = (await response.json()) as { message?: string };
      setMessage({ text: result.message || 'Could not confirm this email.', ok: response.ok });
    } catch {
      setMessage({ text: 'The server is unavailable. Please try again.', ok: false });
    } finally {
      setPending(false);
    }
  }
  return (
    <main id="main" className={`wrap ${styles.authPage}`}>
      <div className={styles.authCard}>
        <div>
          <h1>Confirm email</h1>
          <p>Confirm this address for your admin account.</p>
          {/* Without a token the button cannot work, so say where the link comes from. */}
          {!token && (
            <p className={styles.authHint}>
              Open this page from the link in your confirmation email.
            </p>
          )}
          {/* The live region exists from the first render so the outcome is announced. */}
          <div role="status">
            {message && (
              <p className={message.ok ? styles.authSuccess : styles.authError}>{message.text}</p>
            )}
          </div>
        </div>
        <div className={styles.authForm}>
          <button
            type="button"
            className="button-primary"
            disabled={!token || pending || Boolean(message)}
            onClick={() => void confirm()}
          >
            {pending ? 'Confirming…' : 'Confirm email'}
          </button>
          <Link className="text-link" href="/login/">
            Back to sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
