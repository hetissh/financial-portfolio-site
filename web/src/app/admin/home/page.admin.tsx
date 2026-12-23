// The Homepage route of the merged 'Homepage and profile' editor; it opens at the Home page card.
import type { Metadata } from 'next';
import { ProfileEditorPage } from '@/components/admin/ProfileEditorPage';

export const metadata: Metadata = { title: 'Homepage and profile' };

export default function AdminHomepage() {
  return <ProfileEditorPage focus="home" />;
}
