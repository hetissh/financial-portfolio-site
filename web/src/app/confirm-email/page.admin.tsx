// Opens a one-time email confirmation link without requiring the old browser session.
import { notFound } from 'next/navigation';
import { EmailConfirmation } from '@/components/admin/EmailConfirmation';
import { SignInShell } from '@/components/admin/SignInShell';
import { cloudAdminEnabled } from '@/lib/admin/auth';
import { loadPublicContent } from '@/lib/content';
import { profileJourney } from '@/lib/profile-sections';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Confirm admin email',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};

export default async function ConfirmEmailPage({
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
      <EmailConfirmation token={token} />
    </SignInShell>
  );
}
