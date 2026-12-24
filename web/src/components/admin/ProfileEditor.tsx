// Edits the homepage copy and the profile in one versioned form: the 'Homepage and profile' page.
'use client';
import { createContext, use, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { profileSchema, type Profile, type SiteMode } from '@/lib/content-schema';
import {
  draftToProfile,
  emptyCertification,
  emptyLink,
  fieldId,
  groupIssues,
  issueField,
  profileToDraft,
  today,
  type ContentIssue,
  type ProfileDraft,
} from '@/lib/admin/form';
import {
  ErrorSummary,
  Field,
  SaveStatus,
  savedVersion,
  sendJson,
  useEditorState,
  type SaveState,
} from './fields';
import { AdminPageActions, AdminPageHead, AdminPageIntro, AdminPageTitle } from './AdminPageHead';
import { AdminSection } from './AdminSection';
import { contactIntroFallback } from '@/lib/profile-sections';
import styles from './admin.module.css';
import { BrandMark } from '../BrandMark';

/** profileSchema caps the list at 24, so the editor stops adding rather than failing on save. */
const MAX_CERTIFICATIONS = 24;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MANAGED_RESUME = /^\/downloads\/resumes\/[0-9a-f-]+\.pdf$/;

const logoChoices = [
  { value: 'mark', label: 'A⁽ⁿ⁾ mark' },
  { value: 'monogram', label: 'Monogram' },
] as const;

/** Paths kept in the closed 'Saved for later' card; an error in one of them opens the card. */
const savedForLaterField = (path: string) =>
  path === 'displayName' ||
  path === 'bio' ||
  path.startsWith('about') ||
  ['contact.label', 'contact.heading', 'contact.accent'].includes(path);

/** Long month and year in UTC ('March 2026'), the public credentials wording, stable across SSR. */
function monthYear(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  return new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}

type Update = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => void;

/**
 * Everything the cards share. The editor owns the draft, the issues and the uploads (they lock
 * the whole form), and each card reads what it needs from here instead of a long prop list.
 */
type EditorContextValue = {
  draft: ProfileDraft;
  update: Update;
  issues: Map<string, string[]>;
  resumeUpload: { pending: boolean; error?: string; start: (file: File) => void };
  certificationUpload: {
    pendingKey?: number;
    error?: { key: number; message: string };
    start: (file: File, index: number) => void;
  };
};
const EditorContext = createContext<EditorContextValue | null>(null);
function useEditor() {
  const value = use(EditorContext);
  if (!value) throw new Error('Profile editor cards must render inside ProfileEditor.');
  return value;
}

/** Reads an upload route's JSON reply and returns the stored path only if it has the right shape. */
async function uploadPdf(url: string, file: File, accept: RegExp, fallback: string) {
  const body = new FormData();
  body.set('file', file);
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'X-Portfolio-Admin': '1' },
    body,
  });
  const payload: unknown = await response.json().catch(() => null);
  const record = payload && typeof payload === 'object' ? payload : {};
  const path = Object.values(record).find(
    (value): value is string => typeof value === 'string' && accept.test(value),
  );
  if (!response.ok || !path)
    throw new Error(
      'message' in record && typeof record.message === 'string' ? record.message : fallback,
    );
  return path;
}

/**
 * The merged 'Homepage and profile' editor, served at /admin/home/ and /admin/profile/. It holds
 * one draft of the whole profile and saves it through PUT /admin/api/profile/ with the saved
 * version (If-Match), so a stale tab is refused rather than overwriting newer edits. The page
 * head sits inside the form so 'Save changes' is a real submit button, and the lock fieldset
 * wraps head and body so a save or an upload disables every control at once.
 *
 * `focus="home"` (the Homepage route) moves focus to the Home page card on arrival, so the
 * Homepage link lands on the fields it names. `runtime` picks copy that is true for the build:
 * the static export publishes on the next build, the Cloudflare admin publishes at once.
 */
export function ProfileEditor({
  profile,
  version,
  focus = 'profile',
  runtime,
}: {
  profile: Profile;
  version: string;
  focus?: 'home' | 'profile';
  runtime: { mode: SiteMode; cloud: boolean };
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const { draft, update, dirty, markSaved, reset, ready } = useEditorState<ProfileDraft>(
    profileToDraft(profile),
    draftToProfile,
    formRef,
  );
  const [currentVersion, setVersion] = useState(version);
  const [issues, setIssues] = useState<ContentIssue[]>([]);
  const [failure, setFailure] = useState<string>();
  const [uploadingResume, setUploadingResume] = useState(false);
  const [resumeError, setResumeError] = useState<string>();
  const [uploadingCertification, setUploadingCertification] = useState<number>();
  const [certificationError, setCertificationError] = useState<{
    key: number;
    message: string;
  }>();
  const [state, setState] = useState<SaveState>({ tone: 'idle', text: 'Saved' });
  const grouped = groupIssues(issues);
  const saving = state.tone === 'saving';
  const locked =
    !ready || saving || refreshing || uploadingResume || uploadingCertification !== undefined;
  // The bottom bar keeps the status, Reset and Save in reach once the head has scrolled away.
  // A pristine page does not need it; after the first edit or save it stays for the outcome.
  const showSaveBar = dirty || refreshing || state.tone !== 'idle' || state.text !== 'Saved';

  useEffect(() => {
    if (focus !== 'home') return;
    // Arriving from the Homepage link: start at the Home page card, as an in-page link would.
    document.getElementById('home-page')?.focus();
  }, [focus]);

  async function uploadResume(file: File) {
    setResumeError(undefined);
    if (file.size > MAX_FILE_BYTES || !/\.pdf$/i.test(file.name)) {
      setResumeError('Choose a PDF résumé up to 5 MB.');
      return;
    }
    setUploadingResume(true);
    try {
      const resume = await uploadPdf(
        '/admin/api/profile/resume/',
        file,
        /^\/downloads\/resumes\/[\w-]+\.pdf$/,
        'Could not upload the résumé.',
      );
      update('resume', resume);
      // A new file is a new version; the date stays editable below if the upload was older.
      update('resumeUpdatedAt', today());
    } catch (error) {
      setResumeError(error instanceof Error ? error.message : 'Could not upload the résumé.');
    } finally {
      setUploadingResume(false);
    }
  }

  async function uploadCertification(file: File, index: number) {
    const key = draft.certifications[index].key;
    setCertificationError(undefined);
    if (file.size > MAX_FILE_BYTES || !/\.pdf$/i.test(file.name)) {
      setCertificationError({ key, message: 'Choose a certification PDF up to 5 MB.' });
      return;
    }
    setUploadingCertification(key);
    try {
      const pdf = await uploadPdf(
        '/admin/api/profile/certifications/',
        file,
        /^\/downloads\/certifications\/[0-9a-f-]+\.pdf$/,
        'Could not upload the certification PDF.',
      );
      update(
        'certifications',
        draft.certifications.map((item) => (item.key === key ? { ...item, pdf } : item)),
      );
    } catch (error) {
      setCertificationError({
        key,
        message: error instanceof Error ? error.message : 'Could not upload the certification PDF.',
      });
    } finally {
      setUploadingCertification(undefined);
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving || refreshing) return;
    // The saved version travels with the request to reject stale profile edits.
    setState({ tone: 'saving', text: 'Saving…' });
    const { ok, payload } = await sendJson(
      '/admin/api/profile/',
      'PUT',
      draftToProfile(draft),
      currentVersion,
    );
    setIssues(payload.issues ?? []);
    setFailure(ok || payload.issues ? undefined : payload.message);
    if (!ok) {
      setState({ tone: 'error', text: payload.message ?? 'Could not save.' });
      return;
    }
    const saved = profileSchema.safeParse(payload.record);
    const nextVersion = savedVersion(payload.record);
    if (!saved.success || !nextVersion) {
      setState({
        tone: 'error',
        text: 'The admin returned an invalid save response. Reload before trying again.',
      });
      return;
    }
    setVersion(nextVersion);
    markSaved(draft);
    setState({ tone: 'ok', text: 'Changes saved' });
    startRefresh(() => router.refresh());
  }

  function resetEdits() {
    if (!window.confirm('Discard unsaved edits?')) return;
    reset();
    setIssues([]);
    setFailure(undefined);
    setState({ tone: 'idle', text: 'Edits reset to the last saved version' });
  }

  const saveLabel = saving ? 'Saving…' : 'Save changes';
  const context: EditorContextValue = {
    draft,
    update,
    issues: grouped,
    resumeUpload: {
      pending: uploadingResume,
      error: resumeError,
      start: (file) => void uploadResume(file),
    },
    certificationUpload: {
      pendingKey: uploadingCertification,
      error: certificationError,
      start: (file, index) => void uploadCertification(file, index),
    },
  };

  return (
    <EditorContext value={context}>
      <form
        ref={formRef}
        onSubmit={save}
        autoComplete="off"
        noValidate
        aria-busy={saving || undefined}
        className={styles.hpForm}
      >
        <fieldset className={`${styles.editorLock} ${styles.hpLock}`} disabled={locked}>
          <legend className={styles.srOnly}>Homepage and profile editor</legend>
          <AdminPageHead>
            <AdminPageTitle>Homepage and profile</AdminPageTitle>
            <AdminPageIntro>
              Who you are, what visitors read first, and how to reach you.{' '}
              {runtime.cloud
                ? 'Saved changes appear on the site straight away once the profile is approved.'
                : 'Changes reach the public export with the next build.'}
            </AdminPageIntro>
            <AdminPageActions>
              {/* A new tab keeps an unsaved draft here instead of prompting to leave. */}
              <a className="button-secondary" href="/" target="_blank" rel="noopener noreferrer">
                Preview site<span className={styles.srOnly}> (opens in a new tab)</span>
              </a>
              {dirty && !saving && (
                // The save bar's live status already announces this, so screen readers skip it.
                <span className={styles.unsavedPill} aria-hidden="true">
                  Unsaved changes
                </span>
              )}
              <button type="submit" className="button-primary">
                {saving && <span className="hourglass" aria-hidden="true" />}
                {saveLabel}
              </button>
            </AdminPageActions>
          </AdminPageHead>
          <AdminSection className={styles.hpBody}>
            <div className={styles.hpLayout}>
              <div className={styles.hpMain}>
                <ErrorSummary issues={issues} message={failure} />
                <IdentityCard />
                <HomePageCard />
                <ResumeCard />
                <CertificationsCard />
                <ContactCard />
                <SavedForLaterCard />
              </div>
              <aside className={styles.hpAside} aria-label="Preview and release">
                <HeroPreviewCard />
                <ReleaseCard runtime={runtime} />
                <PublicDetailsPreviewCard />
              </aside>
            </div>
            {showSaveBar && (
              <div className={styles.hpSaveBar}>
                <SaveStatus
                  state={refreshing ? { tone: 'saving', text: 'Updating preview…' } : state}
                  dirty={dirty}
                />
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.secondary}
                    disabled={!dirty || saving || refreshing}
                    onClick={resetEdits}
                  >
                    Reset edits
                  </button>
                  <button type="submit" className="button-primary">
                    {saveLabel}
                  </button>
                </div>
              </div>
            )}
          </AdminSection>
        </fieldset>
      </form>
    </EditorContext>
  );
}

/**
 * A white card of fields with the boards' 32 px serif legend and an optional muted note on the
 * right ('3 of up to 24'). `titleId` lets a route or link move focus to the card.
 */
function Card({
  title,
  meta,
  titleId,
  children,
}: {
  title: string;
  meta?: React.ReactNode;
  titleId?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className={`${styles.fieldset} ${styles.hpCard}`}>
      <legend className={styles.legend}>
        <span className={styles.hpLegend}>
          <span id={titleId} tabIndex={titleId ? -1 : undefined} className={styles.hpLegendTitle}>
            {title}
          </span>
          {meta && <span className={styles.hpLegendMeta}>{meta}</span>}
        </span>
      </legend>
      {children}
    </fieldset>
  );
}

/** An aside card that is not a group of fields: a named region with the same look as Card. */
function AsideCard({
  title,
  id,
  children,
}: {
  title: string;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`${styles.panel} ${styles.hpCard}`} aria-labelledby={id}>
      <h2 id={id} className={styles.hpLegendTitle}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function IdentityCard() {
  const { draft, update, issues } = useEditor();
  return (
    <Card title="Identity">
      <div className={styles.row2}>
        <Field
          field="portfolioTitle"
          label="Portfolio title"
          hint="Up to 70 characters. Shown in the header, hero and footer."
          issues={issues}
        >
          {(props) => (
            <input
              {...props}
              className={styles.input}
              maxLength={70}
              value={draft.portfolioTitle}
              onChange={(event) => update('portfolioTitle', event.target.value)}
            />
          )}
        </Field>
        <Field
          field="role"
          label="Role"
          hint="Shown with the title in the hero, browser tab and link previews. Short works best (about 40 characters)."
          issues={issues}
        >
          {(props) => (
            <input
              {...props}
              className={styles.input}
              value={draft.role}
              onChange={(event) => update('role', event.target.value)}
            />
          )}
        </Field>
      </div>
      <Field
        field="intro"
        label="Introduction"
        hint="Also used as the site description for search engines."
        issues={issues}
      >
        {(props) => (
          <textarea
            {...props}
            className={`${styles.input} ${styles.hpShortText}`}
            rows={2}
            value={draft.intro}
            onChange={(event) => update('intro', event.target.value)}
          />
        )}
      </Field>
      {/* A real fieldset and legend name the radio group; the board's plain label is the look. */}
      <fieldset className={styles.group} id="field-logo">
        <legend className={styles.label}>Logo</legend>
        <div className={styles.hpLogoChoices}>
          {logoChoices.map((choice) => (
            <label className={styles.hpLogoChoice} key={choice.value}>
              <input
                type="radio"
                name="logo"
                value={choice.value}
                checked={draft.logo === choice.value}
                onChange={() => update('logo', choice.value)}
              />
              <span className="monogram" aria-hidden="true">
                <BrandMark logo={choice.value} monogram={draft.monogram || 'FP'} />
              </span>
              <span>{choice.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field field="monogram" label="Monogram" hint="Up to 3 characters." issues={issues}>
        {(props) => (
          <input
            {...props}
            className={styles.input}
            placeholder="Up to 3 characters"
            maxLength={3}
            value={draft.monogram}
            onChange={(event) => update('monogram', event.target.value)}
          />
        )}
      </Field>
    </Card>
  );
}

function HomePageCard() {
  const { draft, update, issues } = useEditor();
  return (
    <Card title="Home page" titleId="home-page">
      <Field
        field="modelHeading"
        label="Painting heading"
        optional
        hint="Up to 80 characters. Fades in over the painting above the example model. Leave both painting fields empty to show the painting alone."
        issues={issues}
      >
        {(props) => (
          <input
            {...props}
            className={styles.input}
            maxLength={80}
            value={draft.modelHeading}
            onChange={(event) => update('modelHeading', event.target.value)}
          />
        )}
      </Field>
      <Field
        field="modelText"
        label="Painting text"
        optional
        hint="Up to 240 characters. Shown under the painting heading; new lines are kept."
        issues={issues}
      >
        {(props) => (
          <textarea
            {...props}
            className={styles.input}
            rows={3}
            maxLength={240}
            value={draft.modelText}
            onChange={(event) => update('modelText', event.target.value)}
          />
        )}
      </Field>
      <Field
        field="researchLead"
        label="Research introduction, first line"
        hint="Up to 100 characters."
        issues={issues}
      >
        {(props) => (
          <input
            {...props}
            className={styles.input}
            maxLength={100}
            value={draft.researchLead}
            onChange={(event) => update('researchLead', event.target.value)}
          />
        )}
      </Field>
      <Field
        field="researchAccent"
        label="Research introduction, second line"
        hint="Up to 100 characters."
        issues={issues}
      >
        {(props) => (
          <input
            {...props}
            className={styles.input}
            maxLength={100}
            value={draft.researchAccent}
            onChange={(event) => update('researchAccent', event.target.value)}
          />
        )}
      </Field>
      {/* The board's note claimed a theme setting and a model taken from a note; neither exists
          (HomeModel is a fixed example), so the note says what is actually fixed. */}
      <p className={styles.hpNote}>
        The hero art and the example DCF model are part of the design and are not edited here.
      </p>
    </Card>
  );
}

function ResumeCard() {
  const { draft, update, issues, resumeUpload } = useEditor();
  const hasResume = Boolean(draft.resume);
  const updated = monthYear(draft.resumeUpdatedAt);
  // Managed uploads are private until saved, so the admin opens them through its own route.
  const openHref = MANAGED_RESUME.test(draft.resume)
    ? `/admin/api/profile/resume/?path=${encodeURIComponent(draft.resume)}`
    : draft.resume;
  return (
    <Card title="Résumé">
      <div className={styles.hpFilePanel} data-state={hasResume ? 'uploaded' : 'empty'}>
        <span>
          <strong>{hasResume ? 'Résumé uploaded' : 'No résumé uploaded'}</strong>
          <span className={styles.hint}>
            {hasResume ? (updated ? `PDF, updated ${updated}` : 'PDF') : 'PDF up to 5 MB.'}
          </span>
        </span>
        <span className={styles.hpFileActions}>
          {hasResume && (
            <a
              className={styles.textLink}
              href={openHref}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open<span className={styles.srOnly}> résumé (opens in a new tab)</span>
            </a>
          )}
          {/* The real file input stays in the form (keyboard, screen readers, tests); its label
              is drawn as the button and shows the focus ring through :has(). */}
          <input
            id="resume-upload"
            type="file"
            accept="application/pdf,.pdf"
            className={styles.srOnly}
            aria-busy={resumeUpload.pending || undefined}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) resumeUpload.start(file);
              event.target.value = '';
            }}
          />
          <label className={styles.hpUploadButton} htmlFor="resume-upload">
            {resumeUpload.pending ? (
              'Uploading résumé…'
            ) : hasResume ? (
              <>
                Replace<span className={styles.srOnly}> résumé</span>
              </>
            ) : (
              'Upload résumé'
            )}
          </label>
          {hasResume && (
            <button
              type="button"
              className={styles.dangerLink}
              onClick={() => {
                update('resume', '');
                update('resumeVisible', false);
                update('resumeUpdatedAt', '');
              }}
            >
              Remove<span className={styles.srOnly}> résumé</span>
            </button>
          )}
        </span>
        {resumeUpload.pending && (
          <p className={styles.srOnly} role="status">
            Uploading résumé…
          </p>
        )}
      </div>
      {resumeUpload.error && (
        <p className={styles.error} role="alert">
          {resumeUpload.error}
        </p>
      )}
      <div className={styles.row2}>
        <Field field="resumeLabel" label="Résumé link label" optional issues={issues}>
          {(props) => (
            <input
              {...props}
              className={styles.input}
              maxLength={80}
              value={draft.resumeLabel}
              onChange={(event) => update('resumeLabel', event.target.value)}
            />
          )}
        </Field>
        <Field
          field="resumeUpdatedAt"
          label="Résumé updated"
          optional
          hint="Set when you upload. Shown as “PDF, updated Month YYYY”; empty shows “PDF”."
          issues={issues}
        >
          {(props) => (
            <input
              {...props}
              type="date"
              className={styles.input}
              disabled={!hasResume}
              value={draft.resumeUpdatedAt}
              onChange={(event) => update('resumeUpdatedAt', event.target.value)}
            />
          )}
        </Field>
      </div>
      <Disclosure summary="Use an existing file path instead" forceOpen={issues.has('resume')}>
        <Field
          field="resume"
          label="Résumé file path"
          optional
          hint="A PDF already published with the site, for example /downloads/resume.pdf."
          issues={issues}
        >
          {(props) => (
            <input
              {...props}
              className={styles.input}
              spellCheck={false}
              value={draft.resume}
              onChange={(event) => update('resume', event.target.value)}
            />
          )}
        </Field>
      </Disclosure>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={draft.resumeVisible}
          disabled={!hasResume}
          onChange={(event) => update('resumeVisible', event.target.checked)}
        />
        <span>
          Show résumé link on site
          {!hasResume && <small>Upload a résumé first.</small>}
        </span>
      </label>
    </Card>
  );
}

/**
 * Open state for a disclosure that must open when `force` turns true (a save reported an error
 * inside it) but can still be closed afterwards. Adjusting state during render, rather than in
 * an effect, opens it in the same render that shows the error summary.
 */
function useForcedOpen(force: boolean) {
  const [open, setOpen] = useState(force);
  const [forced, setForced] = useState(force);
  if (force !== forced) {
    setForced(force);
    if (force) setOpen(true);
  }
  return [open, setOpen] as const;
}

/** A details row that opens itself when `forceOpen` turns true, e.g. when it hides a field error. */
function Disclosure({
  summary,
  forceOpen,
  children,
}: {
  summary: string;
  forceOpen: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useForcedOpen(forceOpen);
  return (
    <details
      className={styles.disclosure}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <span>{summary}</span>
        <span className={styles.disclosureAction} aria-hidden="true">
          {open ? 'Hide' : 'Show'}
        </span>
      </summary>
      <div>{children}</div>
    </details>
  );
}

function CertificationsCard() {
  const { draft, update, issues } = useEditor();
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
  const focusKey = useRef<number>(undefined);
  const count = draft.certifications.length;
  const full = count >= MAX_CERTIFICATIONS;

  // Rows with a validation issue open (in the same render as the error summary), so its links
  // always reach a visible field; the owner can still close them afterwards.
  const withIssues = draft.certifications
    .filter((_, index) =>
      [...issues.keys()].some((path) => path.startsWith(`certifications.${index}.`)),
    )
    .map((item) => item.key);
  const issueSignature = withIssues.join(',');
  const [seenIssues, setSeenIssues] = useState(issueSignature);
  if (issueSignature !== seenIssues) {
    setSeenIssues(issueSignature);
    if (withIssues.length) setOpened((current) => new Set([...current, ...withIssues]));
  }

  useEffect(() => {
    if (focusKey.current === undefined) return;
    // A new row opens with its name field ready for typing.
    const index = draft.certifications.findIndex((item) => item.key === focusKey.current);
    if (index >= 0) document.getElementById(fieldId(`certifications.${index}.name`))?.focus();
    focusKey.current = undefined;
  }, [draft.certifications]);

  const toggle = (key: number) =>
    setOpened((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <Card title="Certifications" meta={`${count} of up to ${MAX_CERTIFICATIONS}`}>
      {count === 0 && <p className={styles.hpNote}>No certifications yet.</p>}
      {draft.certifications.map((item, index) => (
        <CertificationRow
          key={item.key}
          index={index}
          open={opened.has(item.key)}
          onToggle={() => toggle(item.key)}
        />
      ))}
      <button
        type="button"
        className={styles.addButton}
        disabled={full}
        aria-describedby={full ? 'certifications-full' : undefined}
        onClick={() => {
          const added = emptyCertification();
          update('certifications', [...draft.certifications, added]);
          setOpened((current) => new Set(current).add(added.key));
          focusKey.current = added.key;
        }}
      >
        Add a certification
      </button>
      {full && (
        <p className={styles.hint} id="certifications-full">
          The site lists up to 24 certifications. Remove one to add another.
        </p>
      )}
    </Card>
  );
}

/**
 * One certification as the boards' summary row (name, issuer and date, Show on site, Edit). Edit
 * reveals the full editor below the summary (the card opens rows that have validation issues).
 */
function CertificationRow({
  index,
  open,
  onToggle,
}: {
  index: number;
  open: boolean;
  onToggle: () => void;
}) {
  const { draft, update, issues, certificationUpload } = useEditor();
  const item = draft.certifications[index];
  const prefix = `certifications.${index}.`;
  const expanded = open;
  // By position: entry keys come from a counter that differs between server and browser.
  const panelId = `certification-${index + 1}-editor`;
  const issued = monthYear(item.issuedAt);
  const name = item.name.trim() || 'Untitled certification';
  const change = (changes: Partial<ProfileDraft['certifications'][number]>) =>
    update(
      'certifications',
      draft.certifications.map((entry, position) =>
        position === index ? { ...entry, ...changes } : entry,
      ),
    );
  const move = (offset: -1 | 1) => {
    const items = [...draft.certifications];
    [items[index + offset], items[index]] = [items[index], items[index + offset]];
    update('certifications', items);
  };
  const textField = (
    key: 'name' | 'issuer' | 'credentialId' | 'url',
    label: string,
    extra: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <Field
      field={`${prefix}${key}`}
      label={label}
      optional={key === 'credentialId' || key === 'url'}
      issues={issues}
    >
      {(props) => (
        <input
          {...props}
          {...extra}
          className={styles.input}
          value={item[key]}
          onChange={(event) => change({ [key]: event.target.value })}
        />
      )}
    </Field>
  );
  const dateField = (key: 'issuedAt' | 'expiresAt', label: string) => (
    <Field field={`${prefix}${key}`} label={label} optional issues={issues}>
      {(props) => (
        <input
          {...props}
          type="date"
          className={styles.input}
          value={item[key]}
          onChange={(event) => change({ [key]: event.target.value })}
        />
      )}
    </Field>
  );

  return (
    <div
      className={styles.hpCertRow}
      data-open={expanded || undefined}
      role="group"
      aria-label={`Certification ${index + 1}`}
    >
      <div className={styles.hpCertSummary}>
        <span className={styles.hpCertText}>
          <strong>{name}</strong>
          <span className={styles.hint}>
            {[item.issuer.trim(), issued && `Issued ${issued}`].filter(Boolean).join(', ') ||
              'No issuer yet'}
          </span>
        </span>
        <span className={styles.hpCertActions}>
          <label className={styles.hpInlineCheck}>
            <input
              type="checkbox"
              checked={item.visible}
              onChange={(event) => change({ visible: event.target.checked })}
            />
            Show on site
          </label>
          <button
            type="button"
            className={styles.textLink}
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={onToggle}
          >
            {expanded ? 'Close' : 'Edit'}
            <span className={styles.srOnly}> {name}</span>
          </button>
        </span>
      </div>
      <div id={panelId} className={styles.hpCertEditor} hidden={!expanded}>
        {expanded && (
          <>
            <div className={styles.row2}>
              {textField('name', `Certification ${index + 1} name`)}
              {textField('issuer', 'Issuer')}
            </div>
            <div className={styles.row2}>
              {dateField('issuedAt', 'Issue date')}
              {dateField('expiresAt', 'Expiry date')}
            </div>
            <div className={styles.row2}>
              {textField('credentialId', 'Credential ID')}
              {textField('url', 'Verification URL', { inputMode: 'url', placeholder: 'https://' })}
            </div>
            <Field
              field={`${prefix}pdf`}
              label="Certification PDF"
              optional
              hint="Upload a PDF up to 5 MB, then save."
              issues={issues}
            >
              {(props) => (
                <input
                  {...props}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) certificationUpload.start(file, index);
                    event.target.value = '';
                  }}
                />
              )}
            </Field>
            {certificationUpload.pendingKey === item.key && (
              <p className={styles.hint} role="status">
                Uploading certification PDF…
              </p>
            )}
            {certificationUpload.error?.key === item.key && (
              <p className={styles.error} role="alert">
                {certificationUpload.error.message}
              </p>
            )}
            {item.pdf && (
              <p className={styles.hpInlineActions}>
                <a
                  className={styles.textLink}
                  href={`/admin/api/profile/certifications/?path=${encodeURIComponent(item.pdf)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open current PDF
                </a>
                <button
                  type="button"
                  className={styles.dangerLink}
                  onClick={() => change({ pdf: '' })}
                >
                  Remove PDF
                </button>
              </p>
            )}
            <div className={styles.hpRowTools}>
              <button
                type="button"
                className={styles.iconButton}
                disabled={index === 0}
                aria-label={`Move certification ${index + 1} up`}
                onClick={() => move(-1)}
              >
                <ArrowUp size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={styles.iconButton}
                disabled={index === draft.certifications.length - 1}
                aria-label={`Move certification ${index + 1} down`}
                onClick={() => move(1)}
              >
                <ArrowDown size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`${styles.secondary} ${styles.delete}`}
                aria-label={`Remove certification ${index + 1}`}
                onClick={() =>
                  update(
                    'certifications',
                    draft.certifications.filter((_, position) => position !== index),
                  )
                }
              >
                Remove
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ContactCard() {
  const { draft, update, issues } = useEditor();
  const setContact = (changes: Partial<ProfileDraft['contact']>) =>
    update('contact', { ...draft.contact, ...changes });
  const setLink = (index: number, changes: Partial<ProfileDraft['contactLinks'][number]>) =>
    update(
      'contactLinks',
      draft.contactLinks.map((item, i) => (i === index ? { ...item, ...changes } : item)),
    );
  const moveLink = (index: number, offset: -1 | 1) => {
    const links = [...draft.contactLinks];
    [links[index + offset], links[index]] = [links[index], links[index + offset]];
    update('contactLinks', links);
  };
  const emailLabel = draft.contact.emailLabel.trim() || 'Email me';
  return (
    <Card title="Contact">
      <div className={styles.row2}>
        <Field
          field="contact.email"
          label="Contact email"
          optional
          hint={`Shown as the ${emailLabel} link in Get in touch.`}
          issues={issues}
        >
          {(props) => (
            <input
              {...props}
              className={styles.input}
              type="email"
              autoComplete="off"
              placeholder="you@example.com"
              value={draft.contact.email}
              onChange={(event) => setContact({ email: event.target.value })}
            />
          )}
        </Field>
        <Field field="contact.emailSubject" label="Email subject" issues={issues}>
          {(props) => (
            <input
              {...props}
              className={styles.input}
              maxLength={200}
              value={draft.contact.emailSubject}
              onChange={(event) => setContact({ emailSubject: event.target.value })}
            />
          )}
        </Field>
      </div>
      <Field field="contact.emailLabel" label="Email link label" issues={issues}>
        {(props) => (
          <input
            {...props}
            className={styles.input}
            value={draft.contact.emailLabel}
            onChange={(event) => setContact({ emailLabel: event.target.value })}
          />
        )}
      </Field>
      <Field
        field="contact.intro"
        label="Contact introduction"
        hint={`The line under Get in touch. Leave it empty to show “${contactIntroFallback}”`}
        issues={issues}
      >
        {(props) => (
          <input
            {...props}
            className={styles.input}
            maxLength={200}
            value={draft.contact.intro}
            onChange={(event) => setContact({ intro: event.target.value })}
          />
        )}
      </Field>
      <p className={styles.hpNote}>
        Use <code className={styles.code}>mailto:</code> or full https:// addresses. Links without
        both a label and address are left out.
      </p>
      {draft.contactLinks.map((link, index) => (
        <div
          className={styles.hpLinkRow}
          key={link.key}
          role="group"
          aria-label={`Contact link ${index + 1}`}
        >
          <Field field={`contactLinks.${index}.label`} label="Link label" issues={issues}>
            {(props) => (
              <input
                {...props}
                className={styles.input}
                placeholder="LinkedIn"
                value={link.label}
                onChange={(event) => setLink(index, { label: event.target.value })}
              />
            )}
          </Field>
          {/* inputMode rather than type=url, so mailto: addresses are accepted while typing. */}
          <Field field={`contactLinks.${index}.href`} label="URL" issues={issues}>
            {(props) => (
              <input
                {...props}
                className={styles.input}
                inputMode="url"
                spellCheck={false}
                placeholder="https:// or mailto:"
                value={link.href}
                onChange={(event) => setLink(index, { href: event.target.value })}
              />
            )}
          </Field>
          <div className={styles.hpRowTools}>
            <button
              type="button"
              className={styles.iconButton}
              disabled={index === 0}
              aria-label={`Move contact link ${index + 1} up`}
              onClick={() => moveLink(index, -1)}
            >
              <ArrowUp size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={styles.iconButton}
              disabled={index === draft.contactLinks.length - 1}
              aria-label={`Move contact link ${index + 1} down`}
              onClick={() => moveLink(index, 1)}
            >
              <ArrowDown size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`${styles.secondary} ${styles.hpRemove}`}
              aria-label={`Remove contact link ${index + 1}`}
              onClick={() =>
                update(
                  'contactLinks',
                  draft.contactLinks.filter((_, i) => i !== index),
                )
              }
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        className={styles.addButton}
        onClick={() => update('contactLinks', [...draft.contactLinks, emptyLink()])}
      >
        Add a link
      </button>
    </Card>
  );
}

/**
 * Profile fields the site does not show today (the About section and the long Contact heading)
 * plus the Name fallback. They stay editable and part of every save, closed by default so the
 * page matches the board, and open by themselves when a save reports a problem inside.
 */
function SavedForLaterCard() {
  const { draft, update, issues } = useEditor();
  const [open, setOpen] = useForcedOpen(
    [...issues.keys()].some((path) => savedForLaterField(issueField(path))),
  );
  const setAbout = (changes: Partial<ProfileDraft['about']>) =>
    update('about', { ...draft.about, ...changes });
  const setContact = (changes: Partial<ProfileDraft['contact']>) =>
    update('contact', { ...draft.contact, ...changes });
  return (
    <details
      className={`${styles.panel} ${styles.hpSaved}`}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <span className={styles.hpLegendTitle}>Saved for later</span>
        <span className={styles.disclosureAction} aria-hidden="true">
          {open ? 'Hide' : 'Show'}
        </span>
      </summary>
      <div className={styles.hpSavedBody}>
        <p className={styles.hpNote}>Kept with your profile but not shown on the site.</p>
        <Field
          field="displayName"
          label="Name"
          hint="Used as the title if Portfolio title is empty."
          issues={issues}
        >
          {(props) => (
            <input
              {...props}
              className={styles.input}
              autoComplete="off"
              value={draft.displayName}
              onChange={(event) => update('displayName', event.target.value)}
            />
          )}
        </Field>
        <h3 className={styles.hpSubheading}>About section</h3>
        <Field field="about.label" label="About section label" issues={issues}>
          {(props) => (
            <input
              {...props}
              className={styles.input}
              value={draft.about.label}
              onChange={(event) => setAbout({ label: event.target.value })}
            />
          )}
        </Field>
        <Field
          field="about.heading"
          label="About heading"
          hint="Use a new line to choose where the heading breaks."
          issues={issues}
        >
          {(props) => (
            <textarea
              {...props}
              className={styles.input}
              rows={2}
              value={draft.about.heading}
              onChange={(event) => setAbout({ heading: event.target.value })}
            />
          )}
        </Field>
        <Field field="about.accent" label="About heading accent" optional issues={issues}>
          {(props) => (
            <input
              {...props}
              className={styles.input}
              value={draft.about.accent}
              onChange={(event) => setAbout({ accent: event.target.value })}
            />
          )}
        </Field>
        <Field
          field="bio"
          label="Biography"
          hint="Separate paragraphs with a blank line."
          issues={issues}
        >
          {(props) => (
            <textarea
              {...props}
              className={`${styles.input} ${styles.tall}`}
              value={draft.bio}
              onChange={(event) => update('bio', event.target.value)}
            />
          )}
        </Field>
        <Field
          field="about.principles"
          label="Principles"
          hint="One statement per line, up to eight. Leave blank to hide them."
          issues={issues}
        >
          {(props) => (
            <textarea
              {...props}
              className={styles.input}
              rows={4}
              value={draft.about.principles.join('\n')}
              onChange={(event) => setAbout({ principles: event.target.value.split('\n') })}
            />
          )}
        </Field>
        <h3 className={styles.hpSubheading}>Contact section</h3>
        <Field field="contact.label" label="Contact section label" issues={issues}>
          {(props) => (
            <input
              {...props}
              className={styles.input}
              value={draft.contact.label}
              onChange={(event) => setContact({ label: event.target.value })}
            />
          )}
        </Field>
        <Field field="contact.heading" label="Contact heading" issues={issues}>
          {(props) => (
            <textarea
              {...props}
              className={styles.input}
              rows={2}
              value={draft.contact.heading}
              onChange={(event) => setContact({ heading: event.target.value })}
            />
          )}
        </Field>
        <Field field="contact.accent" label="Contact heading accent" optional issues={issues}>
          {(props) => (
            <input
              {...props}
              className={styles.input}
              value={draft.contact.accent}
              onChange={(event) => setContact({ accent: event.target.value })}
            />
          )}
        </Field>
      </div>
    </details>
  );
}

/** A miniature of the public home hero; aria-hidden because it repeats the fields' values. */
function HeroPreviewCard() {
  const { draft } = useEditor();
  const title = draft.portfolioTitle || draft.displayName || 'Portfolio title';
  return (
    <AsideCard title="Home hero preview" id="hero-preview-heading">
      <div className={styles.hpHero} aria-hidden="true">
        <span className={styles.hpHeroBrand}>
          <span className="monogram">
            <BrandMark logo={draft.logo} monogram={draft.monogram || 'FP'} />
          </span>
          <span>{title}</span>
        </span>
        <span className={styles.hpHeroTitle}>{title}</span>
        {draft.role && <span className={styles.hpHeroRole}>{draft.role}</span>}
        {draft.intro && <span className={styles.hpHeroIntro}>{draft.intro}</span>}
        <span className={styles.hpHeroButtons}>
          <span className={styles.hpHeroPrimary}>Read the research</span>
          {/* As on the public hero: the résumé button appears only when it is shown on site. */}
          {draft.resume && draft.resumeVisible && (
            <span className={styles.hpHeroSecondary}>{draft.resumeLabel || 'View résumé'}</span>
          )}
        </span>
        <span className={styles.hpHeroResearch}>
          <span>Selected research</span>
          <span>
            {draft.researchLead || 'Research introduction'} {draft.researchAccent}
          </span>
        </span>
      </div>
      <p className={styles.hint}>Updates as you type.</p>
    </AsideCard>
  );
}

/**
 * Release status in words that match the runtime, and the approval the release checks need.
 * The preview strip follows SITE_MODE (not the presence of example notes); the Cloudflare site
 * always reads as production and refuses to serve an unapproved profile.
 */
function ReleaseCard({ runtime }: { runtime: { mode: SiteMode; cloud: boolean } }) {
  const { draft, update } = useEditor();
  return (
    <fieldset className={`${styles.fieldset} ${styles.hpCard}`}>
      <legend className={styles.legend}>
        <span className={styles.hpLegend}>
          <span className={styles.hpLegendTitle}>Release</span>
        </span>
      </legend>
      <p className={styles.hpReleaseCopy}>
        {runtime.mode === 'preview' ? (
          <>
            This is a preview build, so visitors see example notes and the strip{' '}
            <em>Portfolio preview with example research</em>.
          </>
        ) : (
          'This is the production site; example notes are hidden.'
        )}
      </p>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={draft.approved}
          onChange={(event) => update('approved', event.target.checked)}
        />
        <span>
          Approved for release
          <small>
            {runtime.cloud
              ? 'The public site stays unavailable until the profile is approved.'
              : 'Production builds refuse to run until the profile is approved.'}{' '}
            Tick this only after reviewing every field.
          </small>
        </span>
      </label>
      <a className={styles.hpReleaseLink} href="/admin/#release-heading">
        Review release checks
      </a>
    </fieldset>
  );
}

/** What the Get in touch band and the credentials list will show, from the current draft. */
function PublicDetailsPreviewCard() {
  const { draft } = useEditor();
  const links = draft.contactLinks.filter((item) => item.label && item.href);
  const certifications = draft.certifications.filter(
    (item) => item.visible && item.name && item.issuer,
  );
  const resume = draft.resume && draft.resumeVisible;
  const empty = !draft.contact.email && !links.length && !resume && !certifications.length;
  return (
    <AsideCard title="Contact and credentials preview" id="details-preview-heading">
      <div className={styles.hpHero} aria-hidden="true">
        <span className={styles.hpHeroResearch}>
          <span>Get in touch</span>
          <span>{draft.contact.intro.trim() || contactIntroFallback}</span>
        </span>
        {!empty && (
          <ul className={styles.hpDetailList}>
            {draft.contact.email && <li>{draft.contact.emailLabel || 'Email me'}</li>}
            {links.map((item) => (
              <li key={item.key}>{item.label}</li>
            ))}
            {resume && <li>{draft.resumeLabel || 'View résumé'}</li>}
            {certifications.map((item) => (
              <li key={item.key}>
                {item.name} · {item.issuer}
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className={styles.hint}>
        {empty
          ? 'Add a contact method, résumé, or certification to show these sections.'
          : 'Updates as you type.'}
      </p>
    </AsideCard>
  );
}
