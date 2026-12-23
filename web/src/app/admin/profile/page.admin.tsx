// The Profile route of the merged 'Homepage and profile' editor.
import type { Metadata } from 'next';
import { ProfileEditorPage } from '@/components/admin/ProfileEditorPage';

export const metadata: Metadata = { title: 'Homepage and profile' };

export default function AdminProfile() {
  return <ProfileEditorPage focus="profile" />;
}
