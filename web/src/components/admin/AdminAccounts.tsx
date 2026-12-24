// Lists the two fixed admin slots with their actions.
'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AdminId, PublicAdmin } from '@/lib/admin/auth-store';
import { PasswordInput } from './PasswordInput';
import styles from './admin.module.css';

/**
 * How admins sign in on this runtime. 'password' is the local admin (scrypt passwords, emailed
 * confirmations); 'access' is the Cloudflare admin, where Access one-time codes replace both and
 * the password and email routes answer 404, so their forms are not shown.
 */
export type SignInMethod = 'password' | 'access';

type Panel = { id: AdminId; kind: 'rename' | 'email' };
type Message = { tone: 'ok' | 'error'; text: string };
type SlotChanges = { name: string; status: 'active' };

/** '3 Dec 2026' in UTC with a fixed locale, so the server and browser render the same text. */
const signInDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function metaLine(admin: PublicAdmin, self: boolean) {
  const signedIn = self
    ? 'signed in now'
    : admin.lastLoginAt
      ? `last signed in ${signInDate.format(new Date(admin.lastLoginAt))}`
      : 'never signed in';
  return [
    admin.email || 'No email linked',
    admin.status === 'active' ? 'Active' : 'Access removed',
    signedIn,
  ].join(', ');
}

/**
 * Admin management. There are exactly two permanent accounts (no invitations, roles or removal).
 * Each admin renames only their own account and changes only their own email, with their password
 * and a confirmation at the new address; the server refuses anything else. Updates send the
 * slot's `updatedAt`, so a change made elsewhere is refused with 409 instead of overwritten.
 */
export function AdminAccounts({
  initial,
  currentId,
  signIn,
  children,
}: {
  initial: PublicAdmin[];
  currentId: AdminId;
  signIn: SignInMethod;
  /** Further cards for the main column, below the admins. */
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const [admins, setAdmins] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>();
  const [panel, setPanel] = useState<Panel>();

  async function saveSlot(admin: PublicAdmin, changes: SlotChanges) {
    if (busy) return false;
    setBusy(true);
    setMessage(undefined);
    try {
      const response = await fetch(`/admin/api/admins/${admin.id}/`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...changes, updatedAt: admin.updatedAt }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        admins?: PublicAdmin[];
        message?: string;
      };
      if (!response.ok || !result.admins) {
        setMessage({ tone: 'error', text: result.message || 'Could not update this admin.' });
        return false;
      }
      setAdmins(result.admins);
      setMessage({ tone: 'ok', text: 'Admin account updated.' });
      router.refresh();
      return true;
    } catch {
      setMessage({ tone: 'error', text: 'The server is unavailable. Please try again.' });
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.amLayout}>
      <div className={styles.amMain}>
        <section
          className={`${styles.panel} ${styles.hpCard} ${styles.amCard}`}
          aria-labelledby="admins-heading"
        >
          <h2 id="admins-heading" className={styles.hpLegendTitle}>
            Admins
          </h2>
          <ul className={`${styles.rowList} ${styles.amList}`}>
            {admins.map((admin) => (
              <AdminRow
                key={admin.id}
                admin={admin}
                self={admin.id === currentId}
                signIn={signIn}
                busy={busy}
                panel={panel?.id === admin.id ? panel.kind : undefined}
                onPanel={(kind) =>
                  setPanel((open) =>
                    open?.id === admin.id && open.kind === kind
                      ? undefined
                      : { id: admin.id, kind },
                  )
                }
                onClose={() => setPanel(undefined)}
                saveSlot={saveSlot}
              />
            ))}
          </ul>
          {/* Both regions stay mounted so a new message is announced when it appears. */}
          <div role="status">
            {message?.tone === 'ok' && <p className={styles.amMessage}>{message.text}</p>}
          </div>
          <div role="alert">
            {message?.tone === 'error' && <p className={styles.amMessage}>{message.text}</p>}
          </div>
          <p className={styles.amFoot}>
            There are two permanent admin accounts. You can change only your own details.
          </p>
        </section>
        {children}
      </div>
    </div>
  );
}

function AdminRow({
  admin,
  self,
  signIn,
  busy,
  panel,
  onPanel,
  onClose,
  saveSlot,
}: {
  admin: PublicAdmin;
  self: boolean;
  signIn: SignInMethod;
  busy: boolean;
  panel?: Panel['kind'];
  onPanel: (kind: Panel['kind']) => void;
  onClose: () => void;
  saveSlot: (admin: PublicAdmin, changes: SlotChanges) => Promise<boolean>;
}) {
  const panelId = `${admin.id}-${panel ?? 'panel'}`;
  // Email changes need a password, so they exist only with password sign-in.
  const canChangeEmail = self && signIn === 'password';
  return (
    <li>
      <div className={styles.amText}>
        <strong>
          {admin.name}
          {self && <span className={styles.amYou}> (you)</span>}
        </strong>
        <span className={styles.amMeta}>{metaLine(admin, self)}</span>
      </div>
      {self && (
        <div className={styles.amActions}>
          <button
            type="button"
            className={styles.textLink}
            aria-expanded={panel === 'rename'}
            aria-controls={panel === 'rename' ? panelId : undefined}
            onClick={() => onPanel('rename')}
          >
            Rename<span className={styles.srOnly}> {admin.name}</span>
          </button>
          {canChangeEmail && (
            <button
              type="button"
              className={styles.textLink}
              aria-expanded={panel === 'email'}
              aria-controls={panel === 'email' ? panelId : undefined}
              onClick={() => onPanel('email')}
            >
              Change email<span className={styles.srOnly}> for {admin.name}</span>
            </button>
          )}
        </div>
      )}
      {panel === 'rename' && (
        <RenameForm id={panelId} admin={admin} busy={busy} onClose={onClose} saveSlot={saveSlot} />
      )}
      {panel === 'email' && canChangeEmail && <EmailForm id={panelId} />}
    </li>
  );
}

/** Moves focus into a form that has just opened, so keyboard users land on its first field. */
function useFocusOnOpen() {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLInputElement>('input')?.focus();
  }, []);
  return ref;
}

function RenameForm({
  id,
  admin,
  busy,
  onClose,
  saveSlot,
}: {
  id: string;
  admin: PublicAdmin;
  busy: boolean;
  onClose: () => void;
  saveSlot: (admin: PublicAdmin, changes: SlotChanges) => Promise<boolean>;
}) {
  const ref = useFocusOnOpen();
  const [name, setName] = useState(admin.name);
  return (
    <form
      ref={ref}
      id={id}
      className={styles.amForm}
      aria-label={`Rename ${admin.name}`}
      onSubmit={(event) => {
        event.preventDefault();
        void saveSlot(admin, { name: name.trim(), status: 'active' }).then(
          (saved) => saved && onClose(),
        );
      }}
    >
      <div className={styles.amFormGrid} data-columns="1">
        <label>
          Display name
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            minLength={1}
            maxLength={100}
            required
          />
        </label>
        <button
          className="button-primary"
          disabled={busy || !name.trim() || name.trim() === admin.name}
        >
          Save name
        </button>
      </div>
    </form>
  );
}

/** Requests a change of the signed-in admin's email. The new address must confirm before use. */
function EmailForm({ id }: { id: string }) {
  const ref = useFocusOnOpen();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message>();
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setMessage(undefined);
    const form = event.currentTarget;
    const values = new FormData(form);
    try {
      const response = await fetch('/api/admin-auth/change-email/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: values.get('email'),
          currentPassword: values.get('currentPassword'),
        }),
      });
      const result = (await response.json().catch(() => ({}))) as { message?: string };
      setMessage({
        tone: response.ok ? 'ok' : 'error',
        text: result.message || 'Please try again.',
      });
      if (response.ok) form.reset();
    } catch {
      setMessage({ tone: 'error', text: 'The server is unavailable. Please try again.' });
    } finally {
      setPending(false);
    }
  }
  return (
    <form
      ref={ref}
      id={id}
      className={`${styles.amForm} ${styles.authForm}`}
      aria-label="Change your email"
      onSubmit={(event) => void submit(event)}
    >
      <div className={styles.amFormGrid}>
        <label>
          New email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <PasswordInput
          label="Your current password"
          name="currentPassword"
          autoComplete="current-password"
        />
        <button className="button-primary" disabled={pending}>
          {pending ? 'Sending…' : 'Send confirmation'}
        </button>
      </div>
      <p className={styles.amFoot}>The new address must confirm before it becomes active.</p>
      <div role="status">
        {message?.tone === 'ok' && <p className={styles.amMessage}>{message.text}</p>}
      </div>
      <div role="alert">
        {message?.tone === 'error' && <p className={styles.amMessage}>{message.text}</p>}
      </div>
    </form>
  );
}
