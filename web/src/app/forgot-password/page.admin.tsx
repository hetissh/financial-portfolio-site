// Begins the recovery flow without revealing which email addresses are admins.
import { notFound } from 'next/navigation';
import { AuthForm } from '@/components/admin/AuthForm';
import { SignInShell } from '@/components/admin/SignInShell';
import { cloudAdminEnabled } from '@/lib/admin/auth';
import { loadPublicContent } from '@/lib/content';
import { profileJourney } from '@/lib/profile-sections';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Forgot password', robots: { index: false, follow: false } };

export default async function ForgotPasswordPage() {
  if (cloudAdminEnabled()) notFound();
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
