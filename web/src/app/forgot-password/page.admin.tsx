// Begins the recovery flow without revealing which email addresses are admins.
import { AuthForm } from '@/components/admin/AuthForm';
import { loadPublicContent } from '@/lib/content';
import { profileJourney } from '@/lib/profile-sections';
import { SignInShell } from '@/components/admin/SignInShell';
export const metadata = { title: 'Forgot password', robots: { index: false, follow: false } };
export default async function ForgotPasswordPage() {
  const { profile } = await loadPublicContent();
  return (
    <SignInShell
      title={profileJourney(profile).title}
      logo={profile.logo}
      monogram={profile.monogram}
    >
      <AuthForm mode="forgot" />
    </SignInShell>
  );
}
