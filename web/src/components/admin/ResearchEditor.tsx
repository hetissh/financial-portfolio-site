// Coordinates research-note draft fields, validation, save, and preview, and draws the editor page.
'use client';
import { ArtworkEditor } from './ArtworkEditor';
import { SheetEditor } from './SheetEditor';
import { ResearchSections } from './ResearchSections';
import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { researchSchema, researchStatuses, type Research } from '@/lib/content-schema';
import {
  draftToResearch,
  emptySource,
  groupIssues,
  researchToDraft,
  draftSuggestedScene,
  slugify,
  type ContentIssue,
  type ResearchDraft,
} from '@/lib/admin/form';
import { ResearchCard } from '@/components/ResearchCard';
import { linkedinPostSchema, type LinkedInPost } from '@/lib/linkedin/status';
import { HOME_PAGE_LIMIT } from '@/lib/home-selection';
import {
  ErrorSummary,
  Field,
  SaveStatus,
  savedVersion,
  sendJson,
  useEditorState,
  type SaveState,
} from './fields';
import {
  AdminEditorBack,
  AdminEditorBar,
  AdminEditorHeading,
  AdminEditorTitle,
  AdminPageActions,
} from './AdminPageHead';
import { AdminSection } from './AdminSection';
import { LinkedInPostStatus } from './LinkedInPostStatus';
import { StatusPill } from './StatusPill';
import styles from './admin.module.css';

type Status = Research['status'];

// Short and accurate: Examples appear only in preview builds (see docs/decisions.md).
const statusCopy: Record<Status, { label: string; detail: string }> = {
  draft: { label: 'Draft', detail: 'Hidden from the site. Only visible here.' },
  sample: {
    label: 'Example',
    detail: 'Shown in preview builds, labelled as an example. Not in production.',
  },
  published: { label: 'Published', detail: 'Shown as research in preview and production.' },
};

// Cloud mode keeps notes in D1 and removed notes in the cloud trash, not in local files.
const isCloud = process.env.NEXT_PUBLIC_PORTFOLIO_DATA_SOURCE === 'cloudflare';

/**
 * The head's primary button, named after what it will save. Choosing Example in the Publishing
 * card turns it into 'Save example'; otherwise it publishes ('Publish changes' once the saved
 * note is already published). 'Save draft' beside it always saves a draft.
 */
export function primaryAction(chosen: Status, saved: Status): { status: Status; label: string } {
  if (chosen === 'sample') return { status: 'sample', label: 'Save example' };
  return { status: 'published', label: saved === 'published' ? 'Publish changes' : 'Publish' };
}

/** The LinkedIn outcome the cloud admin adds to a save or removal response, when it is on. */
const responsePost = (record: unknown) =>
  linkedinPostSchema.safeParse((record as { linkedinPost?: unknown } | undefined)?.linkedinPost)
    .data;

const savedTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function ResearchEditor({
  record,
  file,
  version,
  number = 1,
  otherHomeNotes = 0,
  siteHost,
  linkedinPost,
}: {
  number?: number;
  /** How many other notes are ticked for the home page; at the cap a new tick is disabled. */
  otherHomeNotes?: number;
  record?: Research;
  file?: string;
  version?: string;
  /** Host of the configured SITE_URL, shown in the slug hint; omitted when none is set. */
  siteHost?: string;
  /** This note's LinkedIn post; omitted while LinkedIn is off, which hides its fields. */
  linkedinPost?: LinkedInPost;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const { draft, setDraft, update, dirty, markSaved, reset, ready } = useEditorState<ResearchDraft>(
    researchToDraft(record, number),
    draftToResearch,
    formRef,
  );
  const [uploading, setUploading] = useState(false);
  const [writingReset, setWritingReset] = useState(0);
  const [currentVersion, setVersion] = useState(version);
  const [slugEdited, setSlugEdited] = useState(Boolean(record));
  const [issues, setIssues] = useState<ContentIssue[]>([]);
  const [failure, setFailure] = useState<string>();
  const [post, setPost] = useState(linkedinPost);
  // A new note follows its category's suggested scene until the author picks artwork.
  const [coverChosen, setCoverChosen] = useState(Boolean(record));
  // The head shows the last SAVED title and status, so the pill never claims an unsaved choice.
  const [savedNote, setSavedNote] = useState<{ title?: string; status: Status }>({
    title: record?.title,
    status: record?.status ?? 'draft',
  });
  const [state, setState] = useState<SaveState>({
    tone: 'idle',
    text: record ? (isCloud ? 'Saved' : `Saved as ${file}`) : 'Not saved yet',
  });
  const grouped = groupIssues(issues);
  const isNew = !record;
  const locked = !ready || state.tone === 'saving' || refreshing || uploading;
  // Unpublishing deletes the post, which cannot be undone on LinkedIn.
  const postWarning =
    post && post.state !== 'none' ? ' Its LinkedIn post will be deleted too.' : '';
  const primary = primaryAction(draft.status, savedNote.status);
  // A note saved on the home page can always stay ticked (older content may tick more than
  // three); only a new tick is held back while the home page is full.
  const homeFull =
    draft.featuredOrder === '' &&
    record?.featuredOrder === undefined &&
    otherHomeNotes >= HOME_PAGE_LIMIT;
  // Older content may tick more than three notes; say so rather than imply this one will show.
  const overHomeLimit = draft.featuredOrder !== '' && otherHomeNotes >= HOME_PAGE_LIMIT;

  /**
   * Saves the draft. `status` comes from the head's buttons and also moves the Publishing radio,
   * so a failed save leaves the intended status in place for the retry; ⌘S / Ctrl+S saves the
   * status chosen in the radios.
   */
  async function save(status?: Status) {
    if (locked) return;
    const target = status ? { ...draft, status } : draft;
    if (status) setDraft((current) => ({ ...current, status }));
    // The server checks currentVersion so an older tab cannot overwrite a newer save.
    setState({ tone: 'saving', text: 'Saving…' });
    const { ok, payload } = await sendJson(
      isNew ? '/admin/api/research/' : `/admin/api/research/${encodeURIComponent(draft.id)}/`,
      isNew ? 'POST' : 'PUT',
      draftToResearch(target),
      currentVersion,
    );
    setIssues(payload.issues ?? []);
    setFailure(ok || payload.issues ? undefined : payload.message);
    if (!ok) {
      setState({ tone: 'error', text: payload.message ?? 'Could not save.' });
      return;
    }
    const saved = researchSchema.safeParse(payload.record);
    const nextVersion = savedVersion(payload.record);
    const savedFile =
      payload.record && typeof payload.record === 'object' && 'file' in payload.record
        ? payload.record.file
        : undefined;
    if (!saved.success || !nextVersion || savedFile !== `${saved.data.slug}.json`) {
      setState({
        tone: 'error',
        text: 'The admin returned an invalid save response. Reload before trying again.',
      });
      return;
    }
    const next = {
      ...target,
      id: saved.data.id,
      slug: saved.data.slug,
      cover: saved.data.cover,
    };
    setVersion(nextVersion);
    setPost(responsePost(payload.record));
    setDraft(next);
    markSaved(next);
    setSavedNote({ title: saved.data.title, status: saved.data.status });
    // No save time is stored, so the line reports this session's save by the browser clock.
    setState({
      tone: 'ok',
      text: isCloud ? `Saved at ${savedTime()}` : `Saved to ${savedFile} at ${savedTime()}`,
    });
    startRefresh(() => {
      if (isNew) router.replace(`/admin/research/${encodeURIComponent(saved.data.id)}/`);
      else router.refresh();
    });
  }

  function saveDraft() {
    // Saving a live note as a draft takes it off the site, so that needs a confirmation.
    if (
      savedNote.status !== 'draft' &&
      !window.confirm(
        savedNote.status === 'published'
          ? `Save “${savedNote.title}” as a draft? Drafts are hidden, so this unpublishes it.${postWarning}`
          : `Save “${savedNote.title}” as a draft? Drafts are hidden, so it leaves preview builds.`,
      )
    )
      return;
    void save('draft');
  }

  async function remove() {
    if (
      !record ||
      !window.confirm(
        isCloud
          ? `Move “${record.title}” to the trash? It will be removed from the site and kept in the cloud trash.${postWarning}`
          : `Move “${record.title}” to the admin trash? It will be removed from the site. The file is kept in web/.admin-trash/.`,
      )
    )
      return;
    setState({ tone: 'saving', text: 'Removing…' });
    const { ok, payload } = await sendJson(
      `/admin/api/research/${encodeURIComponent(record.id)}/`,
      'DELETE',
      undefined,
      currentVersion,
    );
    if (!ok) {
      setState({ tone: 'error', text: payload.message ?? 'Could not remove the note.' });
      return;
    }
    markSaved(draft);
    // This page is about to close, so a post that could not be deleted must be reported now.
    const left = responsePost(payload.record);
    if (left?.message)
      window.alert(`The note was removed. ${left.message} You can retry in Admin management.`);
    router.push('/admin/');
    router.refresh();
  }

  function resetEdits() {
    if (!window.confirm('Discard unsaved edits?')) return;
    reset();
    // The restored draft has its saved (or first suggested) cover again.
    setCoverChosen(Boolean(record));
    setWritingReset((value) => value + 1);
    setIssues([]);
    setFailure(undefined);
    setState({ tone: 'idle', text: 'Edits reset to the last saved version' });
  }

  const updateSource = (index: number, patch: { title?: string; url?: string }) =>
    update(
      'sources',
      draft.sources.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );

  // The live preview uses fallback text without writing those placeholders to disk.
  const preview = {
    ...draftToResearch(draft),
    title: draft.title || 'Untitled note',
    summary: draft.summary || 'A one-sentence summary appears here.',
    category: draft.category || 'Category',
    slug: draft.slug || 'untitled',
  } as Research;
  const publicPath = `${siteHost ?? ''}/research/${draft.slug || 'url-slug'}/`;
  const slugNote =
    !isNew && draft.slug !== record.slug
      ? 'Changing the slug changes the public URL and renames the file.'
      : isNew && !slugEdited
        ? 'Generated from the title until you edit it.'
        : undefined;
  const summaryLength = draft.summary.trim().length;

  return (
    <form
      ref={formRef}
      className={styles.reForm}
      onSubmit={(event) => {
        // Only ⌘S / Ctrl+S submits: the head's buttons are type="button", so pressing Enter in a
        // field can never publish or unpublish a note by accident.
        event.preventDefault();
        void save();
      }}
      autoComplete="off"
      noValidate
    >
      <AdminEditorBar>
        <AdminEditorBack href="/admin/">Back to overview</AdminEditorBack>
        <AdminEditorHeading>
          <AdminEditorTitle>{savedNote.title ?? 'New research note'}</AdminEditorTitle>
          <StatusPill status={savedNote.status} />
        </AdminEditorHeading>
        <div className={styles.reMeta}>
          <SaveStatus
            state={refreshing ? { tone: 'saving', text: 'Updating preview…' } : state}
            dirty={dirty}
          />
        </div>
        <AdminPageActions>
          {record && (
            <Link
              className="button-secondary"
              href={`/admin/research/${encodeURIComponent(record.id)}/preview/`}
              aria-label={dirty ? 'Preview last saved version' : undefined}
            >
              Preview
            </Link>
          )}
          <button type="button" className="button-secondary" disabled={locked} onClick={saveDraft}>
            Save draft
          </button>
          <button
            type="button"
            className="button-primary"
            disabled={locked}
            onClick={() => void save(primary.status)}
          >
            {state.tone === 'saving' && <span className="hourglass" aria-hidden="true" />}
            {primary.label}
          </button>
        </AdminPageActions>
      </AdminEditorBar>

      <AdminSection>
        <ErrorSummary issues={issues} message={failure} />
        <fieldset className={styles.editorLock} disabled={locked}>
          <legend className={styles.srOnly}>Research editor</legend>
          <nav className={styles.reJumps} aria-label="Editor sections">
            <a href="#editor-note">Details</a>
            <a href="#editor-sections">Writing</a>
            <a href="#editor-sheets">Sheets &amp; models</a>
            <a href="#editor-sources">Sources</a>
            <a href="#editor-publishing">Publishing</a>
            <a href="#editor-cover">Cover</a>
          </nav>
          <div className={styles.reLayout}>
            <div className={styles.reColumn}>
              <fieldset className={styles.fieldset} id="editor-note">
                <legend className={styles.legend}>The note</legend>
                <Field
                  field="title"
                  label="Title"
                  hint="Up to about 70 characters reads best on cards."
                  issues={grouped}
                >
                  {(props) => (
                    <input
                      {...props}
                      className={styles.input}
                      value={draft.title}
                      onChange={(event) => {
                        const title = event.target.value;
                        setDraft((current) => ({
                          ...current,
                          title,
                          slug: slugEdited ? current.slug : slugify(title),
                        }));
                      }}
                    />
                  )}
                </Field>
                <div className={styles.row2}>
                  <Field
                    field="slug"
                    label="URL slug"
                    issues={grouped}
                    hint={
                      <>
                        <span className={styles.reBreak}>{publicPath}</span>
                        {slugNote && <span className={styles.reHintLine}>{slugNote}</span>}
                      </>
                    }
                  >
                    {(props) => (
                      <input
                        {...props}
                        className={styles.input}
                        value={draft.slug}
                        spellCheck={false}
                        autoCapitalize="none"
                        onChange={(event) => {
                          setSlugEdited(true);
                          update('slug', event.target.value);
                        }}
                      />
                    )}
                  </Field>
                  <Field field="category" label="Category" issues={grouped}>
                    {(props) => (
                      <input
                        {...props}
                        className={styles.input}
                        value={draft.category}
                        onChange={(event) => {
                          const category = event.target.value;
                          if (coverChosen) update('category', category);
                          else
                            setDraft((current) => {
                              const next = { ...current, category };
                              const scene = draftSuggestedScene(next, number).id;
                              return { ...next, cover: { type: 'scene', scene } };
                            });
                        }}
                      />
                    )}
                  </Field>
                </div>
                <Field
                  field="tags"
                  label="Tags"
                  optional
                  hint="Separate tags with commas."
                  issues={grouped}
                >
                  {(props) => (
                    <input
                      {...props}
                      className={styles.input}
                      value={draft.tags}
                      onChange={(event) => update('tags', event.target.value)}
                    />
                  )}
                </Field>
                <Field
                  field="summary"
                  label="Summary"
                  hint={`${summaryLength} ${summaryLength === 1 ? 'character' : 'characters'}. Shown on cards and under the title.`}
                  issues={grouped}
                >
                  {(props) => (
                    <textarea
                      {...props}
                      className={`${styles.input} ${styles.reShortText}`}
                      rows={2}
                      value={draft.summary}
                      onChange={(event) => update('summary', event.target.value)}
                    />
                  )}
                </Field>
                <Field
                  field="question"
                  label="Opening line"
                  optional
                  hint="A question or a plain statement, set large at the top of the note. Leave it empty to skip it."
                  issues={grouped}
                >
                  {(props) => (
                    <textarea
                      {...props}
                      className={`${styles.input} ${styles.reShortText}`}
                      rows={2}
                      value={draft.question}
                      // It is one line of text; a textarea only gives long ones room.
                      onChange={(event) =>
                        update('question', event.target.value.replace(/\s*[\r\n]+\s*/g, ' '))
                      }
                    />
                  )}
                </Field>
              </fieldset>

              <ResearchSections
                sections={draft.sections}
                setDraft={setDraft}
                issues={grouped}
                resetKey={writingReset}
                onBusy={setUploading}
                writingDisabled={locked}
              />

              <SheetEditor
                issues={grouped}
                attachments={draft.attachments}
                onChange={(value) => update('attachments', value)}
                onBusy={setUploading}
              />

              <fieldset className={styles.fieldset} id="editor-sources">
                <legend className={styles.legend}>Sources</legend>
                <p className={styles.intro}>
                  Optional, including for published notes. Listed under “Further reading” when
                  added. Use full https:// addresses.
                </p>
                {grouped.get('sources') && (
                  <p className={styles.error} id="field-sources">
                    {grouped.get('sources')!.join(' ')}
                  </p>
                )}
                {draft.sources.map((source, index) => (
                  <div
                    className={styles.reSourceRow}
                    key={source.key}
                    role="group"
                    aria-label={`Source ${index + 1}`}
                  >
                    {/* The board's short visible labels; the hidden prefix keeps each row's
                        names unique ('Source 2 Title') for screen readers and voice control. */}
                    <Field
                      field={`sources.${index}.title`}
                      label={
                        <>
                          <span className={styles.srOnly}>Source {index + 1} </span>Title
                        </>
                      }
                      issues={grouped}
                    >
                      {(props) => (
                        <input
                          {...props}
                          className={styles.input}
                          value={source.title}
                          onChange={(event) => updateSource(index, { title: event.target.value })}
                        />
                      )}
                    </Field>
                    <Field
                      field={`sources.${index}.url`}
                      label={
                        <>
                          <span className={styles.srOnly}>Source {index + 1} </span>URL
                        </>
                      }
                      issues={grouped}
                    >
                      {(props) => (
                        <input
                          {...props}
                          className={styles.input}
                          type="url"
                          inputMode="url"
                          placeholder="https://"
                          value={source.url}
                          onChange={(event) => updateSource(index, { url: event.target.value })}
                        />
                      )}
                    </Field>
                    <button
                      type="button"
                      className={styles.reSmallButton}
                      onClick={() =>
                        update(
                          'sources',
                          draft.sources.filter((_, i) => i !== index),
                        )
                      }
                      aria-label={`Remove source ${index + 1}`}
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className={styles.addButton}
                  onClick={() => update('sources', [...draft.sources, emptySource()])}
                >
                  Add a source
                </button>
              </fieldset>
            </div>

            <aside className={styles.reColumn} aria-label="Note settings">
              <fieldset className={styles.fieldset} id="editor-publishing">
                <legend className={styles.legend}>Publishing</legend>
                <fieldset className={styles.group} id="field-status">
                  <legend className={styles.srOnly}>Status</legend>
                  <div className={styles.choices}>
                    {researchStatuses.map((status) => (
                      <label className={styles.choice} key={status}>
                        <input
                          type="radio"
                          name="status"
                          value={status}
                          checked={draft.status === status}
                          onChange={() => update('status', status)}
                        />
                        <span>
                          <strong>{statusCopy[status].label}</strong>
                          <small>{statusCopy[status].detail}</small>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className={`${styles.row2} ${styles.reDates}`}>
                  <Field field="publishedAt" label="Published" issues={grouped}>
                    {(props) => (
                      <input
                        {...props}
                        className={styles.input}
                        type="date"
                        value={draft.publishedAt}
                        onChange={(event) => update('publishedAt', event.target.value)}
                      />
                    )}
                  </Field>
                  <Field field="updatedAt" label="Updated" optional issues={grouped}>
                    {(props) => (
                      <input
                        {...props}
                        className={styles.input}
                        type="date"
                        value={draft.updatedAt}
                        onChange={(event) => update('updatedAt', event.target.value)}
                      />
                    )}
                  </Field>
                </div>
                <div className={styles.field}>
                  <label className={styles.check}>
                    <input
                      id="field-featuredOrder"
                      type="checkbox"
                      checked={draft.featuredOrder !== ''}
                      disabled={homeFull}
                      onChange={(event) =>
                        update(
                          'featuredOrder',
                          event.target.checked
                            ? String(record?.featuredOrder ?? Math.max(0, number - 1))
                            : '',
                        )
                      }
                      aria-describedby="field-featuredOrder-hint"
                    />
                    <span>Show on home page</span>
                  </label>
                  <p
                    className={`${styles.hint} ${styles.reCheckHint}`}
                    id="field-featuredOrder-hint"
                  >
                    {homeFull
                      ? 'Three notes are already on the home page. Untick one in Overview to add this note.'
                      : overHomeLimit
                        ? 'More than three notes are ticked (saved before the limit), so the home page shows only three of them. Untick some in Overview.'
                        : 'Include in Selected research, up to three notes. With none ticked, the home page shows the first three in notebook order.'}
                  </p>
                  {grouped.get('featuredOrder') && (
                    <p className={styles.error}>{grouped.get('featuredOrder')!.join(' ')}</p>
                  )}
                </div>
                {post && (
                  <div className={styles.field}>
                    <label className={styles.check}>
                      <input
                        type="checkbox"
                        checked={draft.linkedin}
                        onChange={(event) => update('linkedin', event.target.checked)}
                        aria-describedby="linkedin-hint"
                      />
                      <span>Post to LinkedIn</span>
                    </label>
                    <p className={`${styles.hint} ${styles.reCheckHint}`} id="linkedin-hint">
                      Posts as soon as the note is published. Unpublishing it, removing it or
                      unticking this deletes the post.
                    </p>
                    {draft.linkedin && (
                      <Field
                        field="linkedin.caption"
                        label="LinkedIn caption"
                        optional
                        hint="Leave blank to use the summary. The post links to this note."
                        issues={grouped}
                      >
                        {(props) => (
                          <textarea
                            {...props}
                            className={styles.input}
                            rows={4}
                            placeholder={draft.summary}
                            value={draft.linkedinCaption}
                            onChange={(event) => update('linkedinCaption', event.target.value)}
                          />
                        )}
                      </Field>
                    )}
                    {(draft.linkedin || post.state !== 'none') && (
                      <LinkedInPostStatus post={post} onChange={setPost} />
                    )}
                  </div>
                )}
                <Field
                  field="noteNumber"
                  label="Note number"
                  optional
                  hint="Leave blank to number this note automatically from its position in the notebook."
                  issues={grouped}
                >
                  {(props) => (
                    <input
                      {...props}
                      className={styles.input}
                      type="number"
                      min={1}
                      max={9999}
                      step={1}
                      inputMode="numeric"
                      placeholder={`Automatic (${String(number).padStart(2, '0')})`}
                      value={draft.noteNumber}
                      onChange={(event) => {
                        const value = event.target.value;
                        setDraft((current) => {
                          const next = { ...current, noteNumber: value };
                          // Until artwork is picked, the suggested scene follows the number.
                          if (coverChosen) return next;
                          const scene = draftSuggestedScene(next, number).id;
                          return { ...next, cover: { type: 'scene', scene } };
                        });
                      }}
                    />
                  )}
                </Field>
                <Field
                  field="download"
                  label="Download"
                  optional
                  hint={
                    <>
                      A file in <code className={styles.code}>web/public</code>, e.g.{' '}
                      <code className={styles.code}>/downloads/note.pdf</code>.
                    </>
                  }
                  issues={grouped}
                >
                  {(props) => (
                    <input
                      {...props}
                      className={styles.input}
                      spellCheck={false}
                      value={draft.download}
                      onChange={(event) => update('download', event.target.value)}
                    />
                  )}
                </Field>
                <div className={styles.reCardFoot}>
                  <button
                    type="button"
                    className="button-secondary"
                    disabled={locked || !dirty}
                    onClick={resetEdits}
                  >
                    Reset edits
                  </button>
                  {record && (
                    <button type="button" className={styles.reRemove} onClick={remove}>
                      <Trash2 size={15} aria-hidden="true" />
                      Remove note
                    </button>
                  )}
                </div>
              </fieldset>

              <ArtworkEditor
                number={number}
                draft={draft}
                setDraft={setDraft}
                issues={grouped}
                onBusy={setUploading}
                onCoverChosen={() => setCoverChosen(true)}
              />

              <section className={styles.fieldset} aria-labelledby="card-preview-heading">
                <h2 className={styles.legend} id="card-preview-heading">
                  Card preview
                </h2>
                {/* The public card itself, inert so its links cannot leave the editor. */}
                <div className={styles.previewCard} inert>
                  <ResearchCard item={preview} number={number} privatePreview />
                </div>
              </section>
            </aside>
          </div>
        </fieldset>
      </AdminSection>
    </form>
  );
}
