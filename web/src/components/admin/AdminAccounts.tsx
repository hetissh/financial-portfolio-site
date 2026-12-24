// Lists the two fixed admin slots with their actions, and the signed-in admin's own sign-in card.
'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AdminId, PublicAdmin } from '@/lib/admin/auth-store';
import { SceneArt } from '../SceneArt';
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
type SlotChanges = { name: string; status: 'active' | 'disabled' };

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
 * Admin management. There are exactly two equal account slots (no invitations or roles): each
 * row can be renamed, have its email changed (with the actor's password and a confirmation at
 * the new address) and, for the other admin, have access removed or restored. Updates send the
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
  const current = admins.find((admin) => admin.id === currentId);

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
            There are two admin accounts. Removing access disables an account and ends its sessions;
            the other admin can restore it.
          </p>
        </section>
        {children}
      </div>
      <div className={styles.amAside}>
        <SignInDetails signIn={signIn} email={current?.email ?? ''} />
        <div className={styles.amScene} aria-hidden="true">
          <SceneArt scene="bank" />
        </div>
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
  // Email changes need the actor's password, so they exist only with password sign-in; as
  // before, a disabled account's email is not changed until its access is restored.
  const canChangeEmail = signIn === 'password' && (self || admin.status === 'active');
  return (
    <li>
      <div className={styles.amText}>
        <strong>
          {admin.name}
          {self && <span className={styles.amYou}> (you)</span>}
        </strong>
        <span className={styles.amMeta}>{metaLine(admin, self)}</span>
      </div>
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
        {self ? (
          <p className={styles.amSelfNote}>You cannot remove your own access.</p>
        ) : (
          <button
            type="button"
            disabled={busy}
            className={admin.status === 'active' ? styles.dangerLink : styles.textLink}
            onClick={() => {
              const removing = admin.status === 'active';
              if (
                !removing ||
                window.confirm(
                  `Remove ${admin.name}'s admin access? Their sessions will end immediately.`,
                )
              )
                void saveSlot(admin, {
                  name: admin.name,
                  status: removing ? 'disabled' : 'active',
                });
            }}
          >
            {admin.status === 'active' ? 'Remove access' : 'Restore access'}
          </button>
        )}
      </div>
      {panel === 'rename' && (
        <RenameForm id={panelId} admin={admin} busy={busy} onClose={onClose} saveSlot={saveSlot} />
      )}
      {panel === 'email' && canChangeEmail && <EmailForm id={panelId} admin={admin} self={self} />}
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
        void saveSlot(admin, { name: name.trim(), status: admin.status }).then(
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

/**
 * Requests an email change. The actor confirms with their own password; for the other slot the
 * request names it with `targetId`. Either way the new address must confirm before it is used.
 */
function EmailForm({ id, admin, self }: { id: string; admin: PublicAdmin; self: boolean }) {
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
          ...(self ? {} : { targetId: admin.id }),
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
      aria-label={self ? 'Change your email' : `Change email for ${admin.name}`}
      onSubmit={(event) => void submit(event)}
    >
      <div className={styles.amFormGrid}>
        <label>
          New email
          <input name="email" type="email" autoComplete={self ? 'email' : 'off'} required />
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

/** The signed-in admin's password change, or a note that Cloudflare Access handles sign-in. */
function SignInDetails({ signIn, email }: { signIn: SignInMethod; email: string }) {
  const router = useRouter();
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
      const response = await fetch('/api/admin-auth/change-password/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: values.get('currentPassword'),
          newPassword: values.get('newPassword'),
        }),
      });
      const result = (await response.json().catch(() => ({}))) as { message?: string };
      setMessage({
        tone: response.ok ? 'ok' : 'error',
        text: result.message || 'Please try again.',
      });
      if (response.ok) {
        form.reset();
        // A new password revokes every session, this one included, so sign in again.
        router.replace('/login/');
        router.refresh();
      }
    } catch {
      setMessage({ tone: 'error', text: 'The server is unavailable. Please try again.' });
    } finally {
      setPending(false);
    }
  }
  return (
    <section
      className={`${styles.panel} ${styles.hpCard} ${styles.amCard}`}
      aria-labelledby="own-account-heading"
    >
      <h2 id="own-account-heading" className={styles.hpLegendTitle}>
        Your sign-in details
      </h2>
      {signIn === 'access' ? (
        <p className={styles.hpNote}>
          Sign-in uses Cloudflare Access one-time email codes.
          {email && ` Your Access email is ${email}.`} Email and password changes are managed in
          Cloudflare Access.
        </p>
      ) : (
        <form className={styles.authForm} onSubmit={(event) => void submit(event)}>
          <PasswordInput
            label="Current password"
            name="currentPassword"
            autoComplete="current-password"
          />
          <PasswordInput
            label="New password"
            name="newPassword"
            autoComplete="new-password"
            minLength={12}
          />
          <p className={`${styles.amFoot} ${styles.amHint}`}>At least 12 characters.</p>
          <button className="button-primary" disabled={pending}>
            {pending ? 'Changing password…' : 'Change password'}
          </button>
          <div role="status">
            {message?.tone === 'ok' && <p className={styles.amMessage}>{message.text}</p>}
          </div>
          <div role="alert">
            {message?.tone === 'error' && <p className={styles.amMessage}>{message.text}</p>}
          </div>
        </form>
      )}
    </section>
  );
}
