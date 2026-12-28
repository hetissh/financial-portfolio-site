// Starts a new research draft without writing it until the author saves.
import { adminContent } from '@/lib/admin/data-source';
import { cloudAdminEnabled } from '@/lib/admin/auth';
import { requireAdminPageAccess } from '@/lib/admin/page-auth';
import { onHomePage } from '@/lib/home-selection';
import { configuredMetadataOrigin } from '@/lib/metadata-url';
import { runtimeSetting } from '@/lib/runtime-env';
import { linkedinPostFor } from '@/lib/linkedin/publication';
import type { Metadata } from 'next';
import { ResearchEditor } from '@/components/admin/ResearchEditor';
import { AdminMain } from '@/components/admin/AdminSection';

export const metadata: Metadata = { title: 'New note' };
export default async function NewResearch() {
  await requireAdminPageAccess('/admin/research/new/');
  const { research } = await adminContent();
  return (
    <AdminMain>
      {/* The editor renders the head as well, so its Save buttons belong to the same form. */}
      <ResearchEditor
        number={research.filter((item) => item.status !== 'draft').length + 1}
        otherHomeNotes={research.filter(onHomePage).length}
        linkedinPost={cloudAdminEnabled() ? await linkedinPostFor() : undefined}
        siteHost={configuredMetadataOrigin(runtimeSetting('SITE_URL'))?.host}
      />
    </AdminMain>
  );
}
