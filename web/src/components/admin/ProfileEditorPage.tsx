// Server half of the 'Homepage and profile' page, shared by /admin/home/ and /admin/profile/.
import { adminContent } from '@/lib/admin/data-source';
import { cloudAdminEnabled } from '@/lib/admin/auth';
import { requireAdminPageAccess } from '@/lib/admin/page-auth';
import { getSiteMode } from '@/lib/content';
import { AdminMain } from './AdminSection';
import { ProfileEditor } from './ProfileEditor';

/**
 * Loads the saved profile and renders the merged editor. Both routes stay so existing links
 * (the overview's Edit homepage, the release check's profile link) keep working; `focus`
 * decides which nav item is current (AdminNav) and where focus lands. The Cloudflare site always
 * reads as production (lib/cloud/reader.ts), so SITE_MODE only describes the local/export build.
 */
export async function ProfileEditorPage({ focus }: { focus: 'home' | 'profile' }) {
  await requireAdminPageAccess(focus === 'home' ? '/admin/home/' : '/admin/profile/');
  const { profile, profileVersion } = await adminContent();
  const cloud = cloudAdminEnabled();
  return (
    <AdminMain>
      <ProfileEditor
        profile={profile}
        version={profileVersion}
        focus={focus}
        runtime={{ cloud, mode: cloud ? 'production' : getSiteMode() }}
      />
    </AdminMain>
  );
}
