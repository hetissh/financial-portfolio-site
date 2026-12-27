// The tools an approved agent can use. They call the same validated, versioned saves as the
// admin pages, so an agent cannot store anything the editor would refuse. Admin accounts,
// sign-in and the LinkedIn connection are deliberately left out.
import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import {
  adminContent,
  adminCreateResearch,
  adminReorderResearch,
  adminSaveProfile,
  adminSetHomePage,
  adminTrashResearch,
  adminUpdateResearch,
} from '@/lib/admin/data-source';
import { refreshVisitorPages } from '@/lib/admin/guard';
import {
  ContentValidationError,
  RecordNotFoundError,
  VersionConflictError,
} from '@/lib/admin/store';
import type { PublicAdmin } from '@/lib/admin/auth-store';
import { sceneIds, suggestedScene } from '@/lib/artwork';
import { logoStyles, researchStatuses } from '@/lib/content-schema';
import { onHomePage } from '@/lib/home-selection';
import { releaseReadiness } from '@/lib/release-readiness';
import { runtimeSetting } from '@/lib/runtime-env';
import { markdownToDocument, MarkdownError } from './markdown';

const instructions = `Edits a finance research portfolio: its homepage profile and its research notes.
Read before you write: get_note, list_notes and get_profile return a version, and every change
needs the latest one. If a change is refused as out of date, read again and reapply it.
Only status "published" is public on the live site. "sample" is an example shown in previews and
"draft" is private. Create drafts, and publish, unpublish or remove a note only when the person
asked for that. Never invent credentials, figures or sources.`;

const version = z
  .string()
  .regex(/^[a-f0-9]{64}$/)
  .describe('The latest version, from the matching read tool.');
const noteId = z.string().min(1).describe('The note id, such as "note-04".');
const date = z.string().describe('YYYY-MM-DD');

const section = z
  .strictObject({
    heading: z.string(),
    markdown: z
      .string()
      .max(200_000)
      .optional()
      .describe(
        'The section text: paragraphs, ### and #### headings, lists, bold, italic, links. Tables, code and images are not supported.',
      ),
    body: z
      .looseObject({})
      .optional()
      .describe('Existing rich text exactly as get_note returned it, for example to keep images.'),
    paragraphs: z.array(z.string()).optional().describe('Plain paragraphs, as get_note returns.'),
    prompts: z.array(z.string()).optional(),
  })
  .describe('Give the text once: as markdown, or as the body or paragraphs from get_note.');

const cover = z
  .union([
    z.strictObject({ type: z.literal('scene'), scene: z.enum(sceneIds) }),
    z.looseObject({ type: z.literal('image') }),
  ])
  .describe('A drawn scene, or an existing image cover exactly as get_note returned it.');

const attachment = z
  .looseObject({
    kind: z.enum(['google', 'microsoft', 'excel']),
    id: z.uuid().optional().describe('Leave out for a new attachment.'),
    label: z.string(),
    url: z.string().optional().describe('Google Sheets sharing link (google).'),
    embedUrl: z.string().optional().describe('Published embed address (required for microsoft).'),
  })
  .describe('A linked sheet. Excel files must be uploaded in the admin first.');

const noteFields = {
  title: z.string(),
  slug: z.string().describe('Address of the note: lowercase words joined by hyphens.'),
  summary: z.string(),
  category: z.string(),
  tags: z.array(z.string()),
  status: z.enum(researchStatuses),
  publishedAt: date,
  question: z.string().describe('Large opening line; empty leaves it out.'),
  sections: z.array(section).min(1),
  sources: z.array(z.strictObject({ title: z.string(), url: z.string() })),
  attachments: z.array(attachment).max(12),
};
const optionalNoteFields = {
  updatedAt: date,
  noteNumber: z.number().int().min(1).max(9999).describe('Fixed number instead of the automatic.'),
  cover,
  download: z.string().describe('Path of a file already in public/.'),
  linkedin: z
    .strictObject({ caption: z.string().max(2500) })
    .describe('Presence means: post this note to LinkedIn once published, if LinkedIn is set up.'),
};
const nullable = <T extends z.ZodType>(schema: T) => schema.nullable().optional();

const noteChanges = z.strictObject({
  ...z.object(noteFields).partial().shape,
  updatedAt: nullable(optionalNoteFields.updatedAt),
  noteNumber: nullable(optionalNoteFields.noteNumber),
  cover: nullable(optionalNoteFields.cover),
  download: nullable(optionalNoteFields.download),
  linkedin: nullable(optionalNoteFields.linkedin),
});

const profileChanges = z.strictObject({
  displayName: z.string().optional(),
  monogram: z.string().optional().describe('Up to three letters.'),
  logo: nullable(z.enum(logoStyles)),
  role: z.string().optional().describe('The line under the home title.'),
  portfolioTitle: nullable(z.string()).describe('Large home title, up to 70 characters.'),
  headline: z.string().optional(),
  headlineAccent: nullable(z.string()),
  intro: z.string().optional().describe('Home introduction and search description.'),
  researchLead: nullable(z.string()),
  researchAccent: nullable(z.string()),
  modelHeading: nullable(z.string()),
  modelText: nullable(z.string()),
  bio: z.array(z.string()).optional(),
  isPlaceholder: z
    .boolean()
    .optional()
    .describe('false means approved for release. Change it only when the person asks.'),
  contactLinks: z.array(z.strictObject({ label: z.string(), href: z.string() })).optional(),
  resume: nullable(z.string()).describe('Path of an uploaded résumé; new files need the admin.'),
  resumeLabel: nullable(z.string()),
  resumeVisible: z.boolean().optional(),
  resumeUpdatedAt: nullable(date),
  certifications: z
    .array(
      z.strictObject({
        name: z.string(),
        issuer: z.string(),
        issuedAt: date.optional(),
        expiresAt: date.optional(),
        credentialId: z.string().optional(),
        url: z.string().optional(),
        pdf: z.string().optional().describe('Keep as returned; new files need the admin.'),
        visible: z.boolean().optional(),
      }),
    )
    .optional()
    .describe('Replaces the whole list.'),
  about: z
    .strictObject({
      label: z.string().optional(),
      heading: z.string().optional(),
      accent: z.string().optional(),
      principles: z.array(z.string()).optional(),
    })
    .optional(),
  contact: z
    .strictObject({
      label: z.string().optional(),
      heading: z.string().optional(),
      accent: z.string().optional(),
      intro: z.string().optional(),
      email: nullable(z.string()),
      emailLabel: z.string().optional(),
      emailSubject: z.string().optional(),
    })
    .optional(),
});

/** Applies changes over saved values; null removes an optional one. */
function merge(saved: object, changes: object) {
  return Object.fromEntries(
    Object.entries({ ...saved, ...changes }).filter(([, value]) => value !== null),
  );
}

function storedSection({ markdown, ...rest }: z.infer<typeof section>) {
  const given = [markdown, rest.body, rest.paragraphs?.length ? rest.paragraphs : undefined];
  if (given.filter((value) => value !== undefined).length > 1)
    throw new MarkdownError('Give each section either markdown, body or paragraphs, not several.');
  return markdown === undefined ? rest : { ...rest, body: markdownToDocument(markdown) };
}

/** Converts what agents send into the stored shape; the saves then validate every field. */
function storedFields(fields: z.infer<typeof noteChanges>) {
  return {
    ...fields,
    ...(fields.sections && { sections: fields.sections.map(storedSection) }),
    ...(fields.attachments && {
      attachments: fields.attachments.map((item) => ({ ...item, id: item.id ?? randomUUID() })),
    }),
  };
}

const slugFrom = (title: string) =>
  title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

async function findNote(key: string) {
  const { research } = await adminContent();
  const note = research.find((item) => item.id === key || item.slug === key);
  if (!note) throw new RecordNotFoundError(`No research note "${key}". Use list_notes.`);
  return note;
}

const reply = (value: unknown, isError = false) => ({
  content: [
    { type: 'text' as const, text: typeof value === 'string' ? value : JSON.stringify(value) },
  ],
  ...(isError && { isError }),
});

/** Tells the agent what to fix; unexpected faults are logged and kept private. */
function failure(tool: string, error: unknown) {
  if (error instanceof ContentValidationError)
    return reply({ error: 'Fix these fields.', issues: error.issues }, true);
  if (error instanceof VersionConflictError)
    return reply(
      'This was changed since you read it. Read it again, then reapply your change.',
      true,
    );
  if (error instanceof RecordNotFoundError || error instanceof MarkdownError)
    return reply(error.message, true);
  console.error(`MCP tool ${tool} failed:`, error);
  return reply('The portfolio could not complete this. Try again.', true);
}

const reads: ToolAnnotations = { readOnlyHint: true, openWorldHint: false };
const adds: ToolAnnotations = { destructiveHint: false, openWorldHint: true };
const changes: ToolAnnotations = { destructiveHint: true, openWorldHint: true };

/** Builds the server for one request, acting as the admin who approved the agent. */
export function portfolioServer(admin: PublicAdmin, agentName: string) {
  const server = new McpServer({ name: 'portfolio-admin', version: '1.0.0' }, { instructions });

  function tool<T extends z.ZodObject>(
    name: string,
    config: { title: string; description: string; inputSchema: T; annotations: ToolAnnotations },
    run: (input: z.infer<T>) => Promise<unknown>,
  ) {
    const handler = async (input: unknown) => {
      try {
        const result = await run(input as z.infer<T>);
        if (!config.annotations.readOnlyHint) {
          refreshVisitorPages();
          // Records who changed content through which agent, without the content itself.
          console.info(
            JSON.stringify({ event: 'mcp-write', tool: name, admin: admin.id, agent: agentName }),
          );
        }
        return reply(result);
      } catch (error) {
        return failure(name, error);
      }
    };
    server.registerTool<z.ZodObject, z.ZodObject>(name, config, handler);
  }

  tool(
    'get_overview',
    {
      title: 'Get overview',
      description: 'Release checks and how many notes are published, sample and draft.',
      inputSchema: z.strictObject({}),
      annotations: reads,
    },
    async () => {
      const { profile, research } = await adminContent();
      const { checks, ...rest } = releaseReadiness(profile, research, runtimeSetting('SITE_URL'));
      return {
        signedInAs: admin.name,
        ...rest,
        checks: checks.map(({ title, ok, detail }) => ({ title, ok, detail })),
      };
    },
  );

  tool(
    'get_profile',
    {
      title: 'Get homepage and profile',
      description: 'The homepage text, contact details, résumé and certifications, with a version.',
      inputSchema: z.strictObject({}),
      annotations: reads,
    },
    async () => {
      const { profile, profileVersion } = await adminContent();
      return { version: profileVersion, profile };
    },
  );

  tool(
    'update_profile',
    {
      title: 'Update homepage and profile',
      description:
        'Changes only the fields you send. null removes an optional field. Lists are replaced whole; about and contact are merged.',
      inputSchema: z.strictObject({ version, changes: profileChanges }),
      annotations: changes,
    },
    async (input) => {
      const { profile } = await adminContent();
      const { about, contact, ...rest } = input.changes;
      await adminSaveProfile(
        {
          ...merge(profile, rest),
          ...(about && { about: merge(profile.about ?? {}, about) }),
          ...(contact && { contact: merge(profile.contact ?? {}, contact) }),
        },
        input.version,
      );
      const saved = await adminContent();
      return { version: saved.profileVersion, profile: saved.profile };
    },
  );

  tool(
    'list_notes',
    {
      title: 'List research notes',
      description:
        'Every note in notebook order, including drafts, with its version. orderVersion is for reorder_notes and set_home_page.',
      inputSchema: z.strictObject({}),
      annotations: reads,
    },
    async () => {
      const { research, orderVersion } = await adminContent();
      return {
        orderVersion,
        notes: research.map((note) => ({
          id: note.id,
          slug: note.slug,
          title: note.title,
          category: note.category,
          status: note.status,
          publishedAt: note.publishedAt,
          onHomePage: onHomePage(note),
          version: note.version,
        })),
      };
    },
  );

  tool(
    'get_note',
    {
      title: 'Get a research note',
      description: 'One full note with its version.',
      inputSchema: z.strictObject({ id: noteId.describe('The note id or slug.') }),
      annotations: reads,
    },
    async ({ id }) => {
      const { file: _file, version: noteVersion, ...note } = await findNote(id);
      void _file;
      return { version: noteVersion, note };
    },
  );

  tool(
    'create_note',
    {
      title: 'Create a research note',
      description:
        'Adds a note, as a private draft unless you set status. The slug, date and cover are chosen for you when left out.',
      inputSchema: z.strictObject({
        ...z.object(noteFields).partial().shape,
        title: noteFields.title,
        summary: noteFields.summary,
        category: noteFields.category,
        sections: noteFields.sections,
        ...z.object(optionalNoteFields).partial().shape,
      }),
      annotations: adds,
    },
    async (input) => {
      const { research } = await adminContent();
      const saved = await adminCreateResearch({
        slug: slugFrom(input.title),
        tags: [],
        status: 'draft',
        publishedAt: new Date().toISOString().slice(0, 10),
        cover: { type: 'scene', scene: suggestedScene(input.category, research.length + 1).id },
        ...storedFields(input),
      });
      return savedNote(saved);
    },
  );

  tool(
    'update_note',
    {
      title: 'Update a research note',
      description:
        'Changes only the fields you send, including status to publish or unpublish. null removes an optional field. Lists, including sections, are replaced whole; use update_note_section for one section.',
      inputSchema: z.strictObject({ id: noteId, version, changes: noteChanges }),
      annotations: changes,
    },
    async (input) => {
      const note = await findNote(input.id);
      return savedNote(
        await adminUpdateResearch(note.id, merge(note, storedFields(input.changes)), input.version),
      );
    },
  );

  tool(
    'update_note_section',
    {
      title: 'Update one section of a note',
      description:
        'Replaces, adds or removes one section and keeps the others. Use an index one past the last to add a section, and null to remove one.',
      inputSchema: z.strictObject({
        id: noteId,
        version,
        index: z.number().int().min(0).describe('Position in sections, starting at 0.'),
        section: section.nullable(),
      }),
      annotations: changes,
    },
    async (input) => {
      const note = await findNote(input.id);
      const last = note.sections.length - (input.section ? 0 : 1);
      if (input.index > last)
        throw new ContentValidationError([
          { path: 'index', message: `Use a number from 0 to ${last}` },
        ]);
      const sections: unknown[] = [...note.sections];
      sections.splice(input.index, 1, ...(input.section ? [storedSection(input.section)] : []));
      return savedNote(await adminUpdateResearch(note.id, { ...note, sections }, input.version));
    },
  );

  tool(
    'trash_note',
    {
      title: 'Remove a research note',
      description:
        'Moves a note to the trash and takes it off the site. There is no restore tool, so confirm with the person first.',
      inputSchema: z.strictObject({ id: noteId, version }),
      annotations: changes,
    },
    async (input) => {
      const note = await findNote(input.id);
      const result = await adminTrashResearch(note.id, input.version, admin.id);
      return {
        removed: note.id,
        title: note.title,
        ...('linkedinPost' in result && { linkedinPost: result.linkedinPost }),
      };
    },
  );

  tool(
    'reorder_notes',
    {
      title: 'Reorder the notebook',
      description: 'Sets the notebook order. Send every note id exactly once.',
      inputSchema: z.strictObject({ orderVersion: version, ids: z.array(z.string()) }),
      annotations: { ...changes, idempotentHint: true },
    },
    async (input) => {
      const saved = await adminReorderResearch({ ids: input.ids }, input.orderVersion);
      return { orderVersion: saved.version, ids: saved.ids };
    },
  );

  tool(
    'set_home_page',
    {
      title: 'Choose a home page note',
      description:
        'Shows a note in Selected research on the home page, or takes it off. Up to three.',
      inputSchema: z.strictObject({
        orderVersion: version,
        id: noteId,
        onHomePage: z.boolean(),
      }),
      annotations: { ...changes, idempotentHint: true },
    },
    async (input) => {
      const saved = await adminSetHomePage(
        { id: input.id, onHomePage: input.onHomePage },
        input.orderVersion,
      );
      return {
        id: saved.id,
        onHomePage: saved.onHomePage,
        version: saved.noteVersion,
        orderVersion: saved.version,
      };
    },
  );

  return server;
}

type SavedNote =
  Awaited<ReturnType<typeof adminCreateResearch>> | Awaited<ReturnType<typeof adminUpdateResearch>>;

/** Confirms a save briefly: the agent already has the content it sent. */
function savedNote(note: SavedNote) {
  return {
    id: note.id,
    slug: note.slug,
    title: note.title,
    status: note.status,
    version: note.version,
    editPath: `/admin/research/${note.id}/`,
    ...('linkedinPost' in note && { linkedinPost: note.linkedinPost }),
  };
}
