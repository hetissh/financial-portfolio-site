// Accepts a one-time reset link; the browser clears the query after the first render.
import { AuthForm } from '@/components/admin/AuthForm';
import { loadPublicContent } from '@/lib/content';
import { profileJourney } from '@/lib/profile-sections';
import { SignInShell } from '@/components/admin/SignInShell';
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
