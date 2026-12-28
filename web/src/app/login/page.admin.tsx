// Login lives outside the protected admin layout so an unsigned visitor can reach it.
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { AuthForm } from '@/components/admin/AuthForm';
import { ClerkSignInCard, type CloudSignInState } from '@/components/admin/ClerkSignInCard';
import { SignInShell } from '@/components/admin/SignInShell';
import { allowedAdminOrigin, cloudAdminEnabled } from '@/lib/admin/auth';
import { resolveCloudAdmin } from '@/lib/cloud/admins';
import { clerkConfig, safeAdminReturnPath } from '@/lib/cloud/clerk';
import { loadPublicContent } from '@/lib/content';
import { profileJourney } from '@/lib/profile-sections';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin sign in', robots: { index: false, follow: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; status?: string | string[] }>;
}) {
  const { profile } = await loadPublicContent();
  const title = profileJourney(profile).title;

  if (!cloudAdminEnabled()) {
    return (
      <SignInShell title={title} logo={profile.logo} monogram={profile.monogram}>
        <AuthForm mode="login" />
      </SignInShell>
    );
  }

  const requestHeaders = await headers();
  if (!allowedAdminOrigin(requestHeaders.get('host'))) notFound();

  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = safeAdminReturnPath(rawNext);
  const config = clerkConfig();
  const resolved = await resolveCloudAdmin(requestHeaders);

  if (resolved.status === 'active') redirect(nextPath);
  if (resolved.status === 'needs-refresh') {
    redirect(`/api/admin-auth/clerk-handshake/?next=${encodeURIComponent(nextPath)}`);
  }

  const state: CloudSignInState =
    resolved.status === 'misconfigured' || !config
      ? 'unavailable'
      : resolved.status === 'disabled'
        ? 'disabled'
        : resolved.status === 'unauthorized'
          ? 'unauthorized'
          : params.status === 'unconfirmed'
            ? 'unconfirmed'
            : 'signed-out';

  return (
    <SignInShell title={title} logo={profile.logo} monogram={profile.monogram}>
      <ClerkSignInCard publishableKey={config?.publishableKey} state={state} nextPath={nextPath} />
    </SignInShell>
  );
}
