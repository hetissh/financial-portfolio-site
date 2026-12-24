// Keeps each note's LinkedIn post in line with the saved note: creates, updates or deletes it.
// There is no job queue. The saved note and the linkedin_post row together say what is still to
// do, so work that failed or was interrupted is picked up by the next save or by Try again.
import { profileSchema, researchSchema, type Research } from '@/lib/content-schema';
import { database } from '@/lib/cloud/bindings';
import { jsonColumn } from '@/lib/cloud/portfolio';
import { configuredMetadataOrigin } from '@/lib/metadata-url';
import { runtimeSetting } from '@/lib/runtime-env';
import { expireLinkedInConnection, linkedinAccess, linkedinEnabled } from './connection';
import {
  createPost,
  deletePost,
  updatePost,
  type LinkedInAccess,
  type PostResult,
} from './posts-api';
import type { LinkedInPost } from './status';

type PostRow = {
  note_id: string;
  title: string;
  state: 'posting' | 'posted' | 'failed' | 'unknown';
  member_urn: string;
  post_urn: string | null;
  caption: string;
  link: string;
  message: string | null;
  changed_at: number;
};
type Wanted = { title: string; summary: string; caption: string; link: string };

// Longer than the request timeout, so an older 'posting' row can only be an interrupted one.
const POSTING_LIMIT_MS = 60_000;
const reconnect = 'LinkedIn is not connected. Reconnect it in Admin management, then try again.';
const otherMember = 'It was posted by a different LinkedIn account. Reconnect that one.';
const unconfirmed =
  'LinkedIn did not confirm this. Check your LinkedIn profile, and delete the post there if you find it.';

async function postRow(noteId: string) {
  return database()
    .prepare('SELECT * FROM linkedin_post WHERE note_id = ?')
    .bind(noteId)
    .first<PostRow>();
}

function view(noteId: string, row: PostRow | null, message = row?.message ?? null): LinkedInPost {
  if (!row) return { noteId, title: '', state: 'none', message, url: null };
  const interrupted = row.state === 'posting' && Date.now() - row.changed_at > POSTING_LIMIT_MS;
  return {
    noteId,
    title: row.title,
    state: interrupted ? 'unknown' : row.state,
    message: interrupted ? unconfirmed : message,
    url: row.post_urn && `https://www.linkedin.com/feed/update/${row.post_urn}/`,
  };
}

async function savedNote(noteId: string): Promise<Research | undefined> {
  const row = await database()
    .prepare('SELECT body FROM portfolio_research WHERE id = ?')
    .bind(noteId)
    .first<{ body: unknown }>();
  return row ? researchSchema.parse(jsonColumn(row.body)) : undefined;
}

/** Only an opted-in, published note may have a post: never a draft, an example or a removed one. */
const wantsPost = (note: Research | undefined): note is Research =>
  note?.status === 'published' && note.linkedin !== undefined;

/** The note's public address, or why visitors could not open it yet. */
async function publicLink(note: Research): Promise<{ link: string } | { problem: string }> {
  const origin = configuredMetadataOrigin(runtimeSetting('SITE_URL'))?.origin;
  if (!origin) return { problem: 'The site’s public address is not set up on the server.' };
  const profile = await database()
    .prepare('SELECT body FROM portfolio_profile WHERE id = 1')
    .first<{ body: unknown }>();
  if (!profile || profileSchema.parse(jsonColumn(profile.body)).isPlaceholder)
    return { problem: 'Approve the profile for release first, so visitors can open the note.' };
  return { link: `${origin}/research/${note.slug}/` };
}

async function setMessage(noteId: string, message: string | null) {
  await database()
    .prepare('UPDATE linkedin_post SET message = ?, changed_at = ? WHERE note_id = ?')
    .bind(message, Date.now(), noteId)
    .run();
}

async function removeRow(row: PostRow) {
  await database()
    .prepare('DELETE FROM linkedin_post WHERE note_id = ? AND state = ? AND changed_at = ?')
    .bind(row.note_id, row.state, row.changed_at)
    .run();
}

/** Turns a failed result into the sentence to show, and records that access has ended. */
async function problem(access: LinkedInAccess, result: PostResult, uncertain: string) {
  if (result.kind === 'refused') return result.message;
  if (result.kind !== 'signed-out') return uncertain;
  await expireLinkedInConnection(access.memberUrn);
  return reconnect;
}

/** Returns whether the note is now posted. A refusal waits for the author; it is not repeated. */
async function create(noteId: string, access: LinkedInAccess, wanted: Wanted) {
  // Claim the note first: of two saves at once, only one gets to post.
  const claim = await database()
    .prepare(
      `INSERT INTO linkedin_post (note_id, title, state, member_urn, caption, link, changed_at)
       VALUES (?, ?, 'posting', ?, ?, ?, ?)
       ON CONFLICT (note_id) DO UPDATE SET
         title = excluded.title, state = 'posting', member_urn = excluded.member_urn,
         post_urn = NULL, caption = excluded.caption, link = excluded.link, message = NULL,
         changed_at = excluded.changed_at
       WHERE linkedin_post.state = 'failed'`,
    )
    .bind(noteId, wanted.title, access.memberUrn, wanted.caption, wanted.link, Date.now())
    .run();
  if (claim.meta.changes !== 1) return false;
  const result = await createPost(access, wanted);
  const posted = result.kind === 'done';
  const state = posted ? 'posted' : result.kind === 'unknown' ? 'unknown' : 'failed';
  await database()
    .prepare(
      `UPDATE linkedin_post SET state = ?, post_urn = ?, message = ?, changed_at = ?
       WHERE note_id = ? AND state = 'posting'`,
    )
    .bind(
      state,
      posted ? result.postUrn : null,
      posted ? null : await problem(access, result, unconfirmed),
      Date.now(),
      noteId,
    )
    .run();
  return posted;
}

/**
 * Takes one step towards the saved note. Returns 'settled' when nothing more should happen now,
 * optionally with a message that is not worth storing.
 */
async function step(noteId: string): Promise<'again' | { settled: string | null }> {
  const [note, row] = [await savedNote(noteId), await postRow(noteId)];
  // Someone has to look at the profile first; see postAgain.
  if (row?.state === 'posting' || row?.state === 'unknown') return { settled: null };

  if (!wantsPost(note)) {
    if (!row) return { settled: null };
    if (row.state === 'failed' || !row.post_urn) {
      await removeRow(row);
      return { settled: null };
    }
    const access = await linkedinAccess();
    const stillUp = 'Its LinkedIn post is still up.';
    if (access?.memberUrn !== row.member_urn) {
      await setMessage(noteId, `${stillUp} ${access ? otherMember : reconnect}`);
      return { settled: null };
    }
    const result = await deletePost(access, row.post_urn);
    // Deleting twice is harmless, so an unconfirmed delete can simply be tried again.
    if (result.kind === 'done' || result.kind === 'missing') await removeRow(row);
    else
      await setMessage(
        noteId,
        `${stillUp} ${await problem(access, result, 'LinkedIn did not answer. Try again.')}`,
      );
    // The note may have been published again while LinkedIn was answering.
    return result.kind === 'done' || result.kind === 'missing' ? 'again' : { settled: null };
  }

  const address = await publicLink(note);
  if ('problem' in address) return { settled: address.problem };
  const wanted = {
    title: note.title,
    summary: note.summary,
    caption: note.linkedin?.caption || note.summary,
    link: address.link,
  };
  const access = await linkedinAccess();
  if (!row || row.state === 'failed') {
    if (!access) return { settled: reconnect };
    return (await create(noteId, access, wanted)) ? 'again' : { settled: null };
  }

  if (row.caption !== wanted.caption) {
    if (access?.memberUrn !== row.member_urn) {
      await setMessage(noteId, `The post is out of date. ${access ? otherMember : reconnect}`);
      return { settled: null };
    }
    const result = await updatePost(access, row.post_urn!, wanted.caption);
    if (result.kind === 'missing') {
      // Never repost because of an edit: the owner may have deleted it on purpose.
      await database()
        .prepare(
          "UPDATE linkedin_post SET state = 'unknown', message = ?, changed_at = ? WHERE note_id = ? AND state = 'posted'",
        )
        .bind('The post is no longer on LinkedIn.', Date.now(), noteId)
        .run();
      return { settled: null };
    }
    if (result.kind !== 'done') {
      const reason = await problem(access, result, 'LinkedIn did not answer. Try again.');
      await setMessage(noteId, `The post is out of date. ${reason}`);
      return { settled: null };
    }
    await database()
      .prepare(
        "UPDATE linkedin_post SET caption = ?, title = ?, message = NULL, changed_at = ? WHERE note_id = ? AND state = 'posted'",
      )
      .bind(wanted.caption, wanted.title, Date.now(), noteId)
      .run();
    return 'again';
  }

  // LinkedIn cannot change a post's link, and reposting must stay the author's choice.
  const moved = 'The post still links to this note’s old address. LinkedIn cannot change that.';
  const message = row.link === wanted.link ? null : moved;
  if (row.message !== message) await setMessage(noteId, message);
  return { settled: null };
}

/**
 * Call after a note is saved or removed. Never throws, because the note itself is already saved.
 * Returns undefined while LinkedIn is switched off, when nothing is read, sent or stored.
 */
export async function syncLinkedInPost(noteId: string): Promise<LinkedInPost | undefined> {
  try {
    if (!(await linkedinEnabled())) return;
    // A second step catches a save that landed while LinkedIn was answering the first.
    for (let steps = 0; steps < 4; steps++) {
      const outcome = await step(noteId);
      if (outcome === 'again') continue;
      const row = await postRow(noteId);
      return view(noteId, row, outcome.settled ?? row?.message ?? null);
    }
    return view(noteId, await postRow(noteId));
  } catch (error) {
    console.error('LinkedIn sync failed:', error);
    const message = 'LinkedIn could not be updated. Save the note again to retry.';
    return { noteId, title: '', state: 'none', message, url: null };
  }
}

/**
 * The owner has checked LinkedIn and there is no post, so forget the uncertain one and continue.
 * An opted-in, published note is posted afresh; otherwise only the record goes.
 */
export async function postAgain(noteId: string) {
  await database()
    .prepare(
      "DELETE FROM linkedin_post WHERE note_id = ? AND (state = 'unknown' OR (state = 'posting' AND changed_at < ?))",
    )
    .bind(noteId, Date.now() - POSTING_LIMIT_MS)
    .run();
  return syncLinkedInPost(noteId);
}

/** The recorded post for the research editor; undefined while LinkedIn is off or unreadable. */
export async function linkedinPostFor(noteId?: string): Promise<LinkedInPost | undefined> {
  try {
    if (!(await linkedinEnabled())) return;
    if (!noteId) return view('', null);
    const row = await postRow(noteId);
    // For example, it was published while LinkedIn was off or not connected.
    const waiting = !row && wantsPost(await savedNote(noteId));
    return waiting ? view(noteId, row, 'This note has not been posted yet.') : view(noteId, row);
  } catch (error) {
    console.error('Unable to load the LinkedIn post', error);
  }
}

/** Posts that failed, are uncertain, or are still up although their note no longer is. */
export async function linkedinAttention(): Promise<LinkedInPost[]> {
  const { results } = await database()
    .prepare(
      `SELECT post.* FROM linkedin_post post
       LEFT JOIN portfolio_research note
         ON note.id = post.note_id AND note.status = 'published'
         AND json_extract(note.body, '$.linkedin') IS NOT NULL
       WHERE post.state <> 'posted' OR post.message IS NOT NULL OR note.id IS NULL
       ORDER BY post.changed_at DESC`,
    )
    .all<PostRow>();
  return results.map((row) =>
    view(row.note_id, row, row.message ?? 'Its LinkedIn post is still up. Try again to delete it.'),
  );
}
