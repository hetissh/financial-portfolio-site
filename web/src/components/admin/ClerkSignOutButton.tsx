// Signs out of a cloud admin session on both the Worker (revocation + cookie clear) and Clerk.
// Keeps a plain POST form so sign-out still works through the server route if JS is unavailable.
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useClerk } from '@clerk/react';

export function ClerkSignOutButton({
  className,
  describedBy,
  label = 'Sign out',
}: {
  className: string;
  describedBy?: string;
  label?: string;
}) {
  const router = useRouter();
  const clerk = useClerk();
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      // Revoke the Clerk session server-side and expire first-party cookies with CSRF protection.
      await fetch('/api/admin-auth/logout/', {
        method: 'POST',
        credentials: 'same-origin',
        redirect: 'manual',
      }).catch(() => undefined);
      await clerk.signOut({ redirectUrl: '/' });
    } catch {
      router.replace('/');
      router.refresh();
    }
  }

  return (
    <form
      action="/api/admin-auth/logout/"
      method="post"
      onSubmit={(event) => void handleSubmit(event)}
    >
      <button type="submit" className={className} aria-describedby={describedBy} disabled={pending}>
        {pending ? 'Signing out…' : label}
      </button>
    </form>
  );
}
