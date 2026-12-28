// Accepts a one-time reset link; the browser clears the query after the first render.
import { notFound } from 'next/navigation';
import { AuthForm } from '@/components/admin/AuthForm';
import { SignInShell } from '@/components/admin/SignInShell';
import { cloudAdminEnabled } from '@/lib/admin/auth';
import { loadPublicContent } from '@/lib/content';
import { profileJourney } from '@/lib/profile-sections';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Reset password',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  if (cloudAdminEnabled()) notFound();
  const { token } = await searchParams;
  const { profile } = await loadPublicContent();
  return (
    <SignInShell
      title={profileJourney(profile).title}
      logo={profile.logo}
      monogram={profile.monogram}
    >
      <AuthForm mode="reset" token={token} />
    </SignInShell>
  );
}
