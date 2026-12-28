// The admin overview: release readiness, content counts, the research table and the homepage link.
import Link from 'next/link';
import { ResearchOrganizer } from '@/components/admin/ResearchOrganizer';
import { AdminMain, AdminSection } from '@/components/admin/AdminSection';
import {
  AdminPageActions,
  AdminPageHead,
  AdminPageIntro,
  AdminPageTitle,
} from '@/components/admin/AdminPageHead';
import { releaseReadiness } from '@/lib/release-readiness';
import { HOME_PAGE_LIMIT } from '@/lib/home-selection';
import { adminContent } from '@/lib/admin/data-source';
import { requireAdminPageAccess } from '@/lib/admin/page-auth';
import { waitingRequest } from '@/lib/mcp/waiting';
import { runtimeSetting } from '@/lib/runtime-env';
import styles from '@/components/admin/admin.module.css';

type Check = ReturnType<typeof releaseReadiness>['checks'][number];
type RowState = 'blocking' | 'passed' | 'note';
const rowLabels: Record<RowState, string> = {
  blocking: 'Blocking',
  passed: 'Passed',
  note: 'Note',
};
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * One release row: a text label (never colour alone), the check and its detail, and the place to
 * fix it. The address check has no link because SITE_URL is an environment setting.
 */
function ReleaseRow({ state, check }: { state: RowState; check: Check }) {
  return (
    <li className={styles.releaseRow}>
      <span className={styles.releaseText}>
        <strong className={styles.releaseLabel} data-state={state}>
          {rowLabels[state]}
        </strong>
        <span>
          {check.title}
          <small>{check.detail}</small>
        </span>
      </span>
      {check.href && state === 'blocking' && (
        <Link className={styles.releaseAction} href={check.href}>
          {check.id === 'profile' ? 'Edit profile' : 'Create a note'}
        </Link>
      )}
    </li>
  );
}

/** Shows the share of release checks passed; the summary line beside it says the same in words. */
function ReleaseRing({ passed, total }: { passed: number; total: number }) {
  const percent = Math.round((passed / Math.max(1, total)) * 100);
  return (
    <div className={styles.releaseRing} aria-hidden="true">
      <svg viewBox="0 0 160 160">
        <circle className={styles.ringTrack} cx="80" cy="80" r="70" />
        {/* pathLength makes the circumference 100 units, so the dash is the percentage. A round
            cap would still draw a dot at zero, so nothing is drawn then. */}
        {percent > 0 && (
          <circle
            className={styles.ringValue}
            cx="80"
            cy="80"
            r="70"
            pathLength="100"
            strokeDasharray={`${percent} 100`}
          />
        )}
      </svg>
      <span>
        <strong>{percent}%</strong>
        checks passed
      </span>
    </div>
  );
}

export default async function AdminOverview() {
  await requireAdminPageAccess('/admin/');
  const { profile, research: notes, orderVersion } = await adminContent();
  const count = (status: (typeof notes)[number]['status']) =>
    notes.filter((item) => item.status === status).length;
  // The board's checks are invented; these are the real ones that gate a production build.
  const { checks, notices } = releaseReadiness(profile, notes, runtimeSetting('SITE_URL'));
  const blockers = checks.filter((check) => !check.ok);
  const passed = checks.length - blockers.length;
  // Local sign-in always lands here, so point back to an agent that was waiting for it.
  const agentWaiting = Boolean(await waitingRequest());

  return (
    <AdminMain>
      <AdminPageHead size="display">
        <AdminPageTitle>Overview</AdminPageTitle>
        <AdminPageIntro>
          Shape the first impression, arrange your research, and see what is ready to share.
        </AdminPageIntro>
        <AdminPageActions>
          <Link className="button-primary" href="/admin/research/new/">
            New research note
          </Link>
          {/* The phone menu already has View site, so the phone board leaves it out here. */}
          <Link className="button-secondary" href="/" data-phone-hidden>
            View site
          </Link>
        </AdminPageActions>
      </AdminPageHead>

      {agentWaiting && (
        <AdminSection className={styles.agentBand}>
          <section
            className={`${styles.panel} ${styles.homepageCard}`}
            aria-labelledby="agent-waiting-heading"
          >
            <div>
              <h2 id="agent-waiting-heading">An agent is waiting</h2>
              <p>It asked to connect to the portfolio and needs your approval.</p>
            </div>
            <Link className="button-primary" href="/admin/connect/">
              Review request
            </Link>
          </section>
        </AdminSection>
      )}

      <AdminSection className={styles.overviewStatus} label="Release and content status">
        <section
          className={`${styles.panel} ${styles.releaseCard}`}
          aria-labelledby="release-heading"
        >
          <div className={styles.releaseBody}>
            <h2 id="release-heading">Release readiness</h2>
            <p className={styles.releaseSummary}>
              {blockers.length
                ? `${plural(blockers.length, 'check is', 'checks are')} blocking a production build. ${plural(passed, 'check', 'checks')} passed.`
                : `Ready for a production build. All ${checks.length} checks passed.`}
            </p>
            <ul className={styles.releaseList} data-list="blockers">
              {blockers.length ? (
                blockers.map((check) => (
                  <ReleaseRow key={check.id} state="blocking" check={check} />
                ))
              ) : (
                <li className={styles.releaseRow}>
                  <span className={styles.releaseText}>
                    <strong className={styles.releaseLabel} data-state="passed">
                      Ready
                    </strong>
                    <span>All required checks pass.</span>
                  </span>
                </li>
              )}
            </ul>
            <details className={styles.releaseDetails}>
              <summary>See all release checks</summary>
              <ul className={styles.releaseList}>
                {checks.map((check) => (
                  <ReleaseRow
                    key={check.id}
                    state={check.ok ? 'passed' : 'blocking'}
                    check={check}
                  />
                ))}
                {notices.map((notice) => (
                  <li key={notice} className={styles.releaseRow}>
                    <span className={styles.releaseText}>
                      <strong className={styles.releaseLabel} data-state="note">
                        {rowLabels.note}
                      </strong>
                      <span>{notice}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </div>
          <ReleaseRing passed={passed} total={checks.length} />
        </section>

        <section
          className={`${styles.panel} ${styles.statusCard}`}
          aria-labelledby="status-heading"
        >
          <h2 id="status-heading">Content status</h2>
          <dl>
            <dt>Published research</dt>
            <dd>{count('published')}</dd>
            <dt>Drafts in progress</dt>
            <dd>{count('draft')}</dd>
            <dt>Example notes</dt>
            <dd>{count('sample')}</dd>
            <dt>Certifications shown</dt>
            <dd>{profile.certifications.filter((item) => item.visible).length}</dd>
          </dl>
        </section>
      </AdminSection>

      <AdminSection className={styles.notesBand} labelledBy="notes-heading">
        <div className={styles.notesHead}>
          <div>
            <h2 id="notes-heading" className={styles.sectionHeading}>
              Research notes
            </h2>
            <p id="organizer-help" className={styles.sectionIntro}>
              This order is the notebook order: drag a number or use the arrows, then save. Notes
              ticked for the home page appear in Selected research, up to {HOME_PAGE_LIMIT}. With
              none ticked, the first {HOME_PAGE_LIMIT} in this order are shown.
            </p>
          </div>
          <Link className="button-primary" href="/admin/research/new/" data-phone-hidden>
            New research note
          </Link>
        </div>
        {notes.length ? (
          <ResearchOrganizer
            notes={notes.map(
              ({ id, slug, title, category, status, cover, noteNumber, featuredOrder }) => ({
                id,
                slug,
                title,
                category,
                status,
                cover,
                noteNumber,
                featuredOrder,
              }),
            )}
            version={orderVersion}
          />
        ) : (
          <div className={styles.empty}>
            <strong>No research yet.</strong>Create a note to start the notebook.
          </div>
        )}
        <details className={styles.orderingHelp}>
          <summary>How ordering works</summary>
          <p>
            The saved order is shared by the notebook and the home page. Cover numbers update
            automatically unless a note has its own number. Examples appear only in preview builds;
            drafts never appear, even when ticked for the home page.
          </p>
        </details>
      </AdminSection>

      <AdminSection className={styles.homepageBand}>
        <section
          className={`${styles.panel} ${styles.homepageCard}`}
          aria-labelledby="homepage-heading"
        >
          <div>
            <h2 id="homepage-heading">Homepage</h2>
            <p>The words visitors see first: title, introduction and the two research lines.</p>
          </div>
          <Link className="button-secondary" href="/admin/home/">
            Edit homepage
          </Link>
        </section>
      </AdminSection>
    </AdminMain>
  );
}
