// Login lives outside the protected admin layout so an unsigned visitor can reach it.
import { AuthForm } from '@/components/admin/AuthForm';
import { loadPublicContent } from '@/lib/content';
import { profileJourney } from '@/lib/profile-sections';
import { SignInShell } from '@/components/admin/SignInShell';
export const metadata = { title: 'Admin sign in', robots: { index: false, follow: false } };
export default async function LoginPage() {
  const { profile } = await loadPublicContent();
  return (
    <SignInShell
      title={profileJourney(profile).title}
      logo={profile.logo}
      monogram={profile.monogram}
    >
      <AuthForm mode="login" />
    </SignInShell>
  );
}
