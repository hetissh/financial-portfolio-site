// The admin page title block: a large serif title, a muted sub-line and right-aligned actions.
import Link from 'next/link';
import styles from './admin.module.css';

type HeadSize = 'display' | 'page';

/**
 * Opens an admin page on the navy stage, joined to the paper below by a seam. Compose it from the parts instead of passing
 * props, so each page decides what it shows:
 *
 *   <AdminPageHead size="display">
 *     <AdminPageHead.Title>Overview</AdminPageHead.Title>
 *     <AdminPageHead.Intro>Shape the first impression…</AdminPageHead.Intro>
 *     <AdminPageHead.Actions>…buttons…</AdminPageHead.Actions>
 *   </AdminPageHead>
 *
 * `display` is the overview's 96 px title; `page` is the 72 px title of the other pages. A grid
 * keeps the title and intro in the left column and the actions bottom-right, then stacks them
 * on narrow screens. Actions marked `data-phone-hidden` (e.g. a View site link that the phone
 * menu already offers) drop out on phones, as on the phone boards.
 */
export function AdminPageHead({
  size = 'page',
  children,
}: {
  size?: HeadSize;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className={`stage ${styles.adminStage}`}>
        <div className={`public-frame ${styles.pageHead}`} data-size={size}>
          {children}
        </div>
      </header>
      <div className="seam seam-up" aria-hidden="true" />
    </>
  );
}

/**
 * The page's only h1. It keeps `id="top"` and `tabIndex={-1}` so editors can move focus to it
 * (after a save or an error summary) and in-page links can target it.
 */
function Title({ children }: { children: React.ReactNode }) {
  return (
    <h1 id="top" tabIndex={-1} className={styles.pageTitle}>
      {children}
    </h1>
  );
}

function Intro({ children }: { children: React.ReactNode }) {
  return <p className={styles.pageIntro}>{children}</p>;
}

function Actions({ children }: { children: React.ReactNode }) {
  return <div className={styles.pageActions}>{children}</div>;
}

AdminPageHead.Title = Title;
AdminPageHead.Intro = Intro;
AdminPageHead.Actions = Actions;

/**
 * The research editor's compact bar: a back link, the note title with its status pill, a saved
 * line and the editor's actions. An explicit variant rather than a `compact` flag on
 * AdminPageHead, because its parts and layout differ:
 *
 *   <AdminEditorBar>
 *     <AdminEditorBar.Back href="/admin/">Back to overview</AdminEditorBar.Back>
 *     <AdminEditorBar.Heading>
 *       <AdminEditorBar.Title>{title}</AdminEditorBar.Title>
 *       <StatusPill status={status} />
 *     </AdminEditorBar.Heading>
 *     <AdminEditorBar.Meta>Draft saved 2 minutes ago.</AdminEditorBar.Meta>
 *     <AdminEditorBar.Actions>…</AdminEditorBar.Actions>
 *   </AdminEditorBar>
 */
export function AdminEditorBar({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className={`stage ${styles.adminStage}`}>
        <div className={`public-frame ${styles.editorBar}`}>{children}</div>
      </header>
      <div className="seam seam-up" aria-hidden="true" />
    </>
  );
}

function Back({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={styles.editorBack}>
      {children}
    </Link>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return <div className={styles.editorHeading}>{children}</div>;
}

function EditorTitle({ children }: { children: React.ReactNode }) {
  return (
    <h1 id="top" tabIndex={-1} className={styles.editorTitle}>
      {children}
    </h1>
  );
}

/** Small muted line under the title, e.g. the saved state or the file a note is stored in. */
function Meta({ children }: { children: React.ReactNode }) {
  return <p className={styles.editorMeta}>{children}</p>;
}

AdminEditorBar.Back = Back;
AdminEditorBar.Heading = Heading;
AdminEditorBar.Title = EditorTitle;
AdminEditorBar.Meta = Meta;
AdminEditorBar.Actions = Actions;
