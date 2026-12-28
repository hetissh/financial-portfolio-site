// Loads an existing note into the research editor, which draws the page's head and form.
import { automaticNoteNumber } from '@/lib/research-order';
import { onHomePage } from '@/lib/home-selection';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { adminContent } from '@/lib/admin/data-source';
import { cloudAdminEnabled } from '@/lib/admin/auth';
import { requireAdminPageAccess } from '@/lib/admin/page-auth';
import { configuredMetadataOrigin } from '@/lib/metadata-url';
import { runtimeSetting } from '@/lib/runtime-env';
import { linkedinPostFor } from '@/lib/linkedin/publication';
import { ResearchEditor } from '@/components/admin/ResearchEditor';
import { AdminMain } from '@/components/admin/AdminSection';

type Props = { params: Promise<{ id: string }> };
const findNote = async ({ params }: Props) => {
  const { id } = await params;
  await requireAdminPageAccess(`/admin/research/${encodeURIComponent(id)}/`);
  return (await adminContent()).research.find((item) => item.id === id);
};
export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await findNote(props))?.title ?? 'Note not found' };
}
export default async function EditResearch(props: Props) {
  const note = await findNote(props);
  if (!note) notFound();
  const { file, version, ...record } = note;
  const { research } = await adminContent();
  return (
    <AdminMain>
      {/* The editor renders the head as well, so its Save buttons belong to the same form. */}
      <ResearchEditor
        key={record.id}
        record={record}
        number={automaticNoteNumber(research, record.id)}
        otherHomeNotes={research.filter((item) => item.id !== record.id && onHomePage(item)).length}
        file={file}
        version={version}
        linkedinPost={cloudAdminEnabled() ? await linkedinPostFor(record.id) : undefined}
        siteHost={configuredMetadataOrigin(runtimeSetting('SITE_URL'))?.host}
      />
    </AdminMain>
  );
}
