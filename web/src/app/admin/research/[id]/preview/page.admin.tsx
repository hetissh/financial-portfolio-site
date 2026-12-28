// Shows an unpublished note preview inside the local admin.
import { automaticNoteNumber } from '@/lib/research-order';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { adminContent } from '@/lib/admin/data-source';
import { requireAdminPageAccess } from '@/lib/admin/page-auth';
import { ResearchArticle } from '@/components/ResearchArticle';
import styles from '@/components/admin/admin.module.css';

type Props = { params: Promise<{ id: string }> };
const findNote = async ({ params }: Props) => {
  const { id } = await params;
  await requireAdminPageAccess(`/admin/research/${encodeURIComponent(id)}/preview/`);
  return (await adminContent()).research.find((item) => item.id === id);
};
export async function generateMetadata(props: Props): Promise<Metadata> {
  const note = await findNote(props);
  return { title: note ? `Preview: ${note.title}` : 'Note not found' };
}
const visibility = {
  draft: 'Draft — not shown anywhere on the site.',
  sample: 'Example — shown in preview builds only.',
  published: 'Published — shown in preview and production.',
};
export default async function PreviewResearch(props: Props) {
  const note = await findNote(props);
  if (!note) notFound();
  const editHref = `/admin/research/${encodeURIComponent(note.id)}/`;
  return (
    <div className={styles.publicPreview}>
      <ResearchArticle
        note={note}
        number={automaticNoteNumber((await adminContent()).research, note.id)}
        back={{ href: editHref, label: 'Back to editor' }}
        notice={
          <p className={styles.notice} role="note">
            <span>
              <strong>Preview of the saved version.</strong> {visibility[note.status]}
            </span>
            {note.status !== 'draft' && (
              <Link href={`/research/${note.slug}/`}>Open public page</Link>
            )}
          </p>
        }
      />
    </div>
  );
}
