// Client-safe helpers for the local admin: form drafts, conversion to content records,
// and mapping validation issues back to fields. No filesystem access here.
import type { RichDocument } from '../rich-content';
import { aboutDefaults, contactDefaults, profileAbout, profileContact } from '../profile-sections';
import { suggestedScene } from '../artwork';
import { noteNumber } from '../research-order';
import type { Profile, Research, Attachment, LogoStyle } from '@/lib/content-schema';

export type ContentIssue = { path: string; message: string };
export type SectionDraft = {
  key: number;
  heading: string;
  paragraphs: string;
  body?: RichDocument;
  prompts: string;
};
export type SourceDraft = { key: number; title: string; url: string };
export type LinkDraft = { key: number; label: string; href: string };
export type CertificationDraft = {
  key: number;
  name: string;
  issuer: string;
  issuedAt: string;
  expiresAt: string;
  credentialId: string;
  url: string;
  pdf: string;
  visible: boolean;
};
export type ResearchDraft = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  tags: string;
  publishedAt: string;
  updatedAt: string;
  status: Research['status'];
  featuredOrder: string;
  cover: Research['cover'];
  noteNumber: string;
  question: string;
  sections: SectionDraft[];
  sources: SourceDraft[];
  download: string;
  attachments: Attachment[];
  linkedin: boolean;
  linkedinCaption: string;
};
export type ProfileDraft = {
  displayName: string;
  monogram: string;
  logo: LogoStyle;
  role: string;
  portfolioTitle: string;
  headline: string;
  headlineAccent: string;
  intro: string;
  researchLead: string;
  modelHeading: string;
  modelText: string;
  researchAccent: string;
  about: NonNullable<Profile['about']>;
  contact: Omit<NonNullable<Profile['contact']>, 'email'> & { email: string };
  bio: string;
  approved: boolean;
  contactLinks: LinkDraft[];
  resume: string;
  resumeLabel: string;
  resumeVisible: boolean;
  resumeUpdatedAt: string;
  certifications: CertificationDraft[];
};

let lastKey = 0;
export const nextKey = () => ++lastKey;

export function slugify(value: string) {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
}
export const splitParagraphs = (value: string) =>
  value
    .split(/\n\s*\n/)
    .map((item) => item.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);
export const joinParagraphs = (items: string[] = []) => items.join('\n\n');
export const splitLines = (value: string) =>
  value
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean);
export const splitTags = (value: string) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
const optional = (value: string) => value.trim() || undefined;
/** The editor's local calendar date as YYYY-MM-DD (new notes, résumé upload stamps). */
export const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

export const emptySection = (): SectionDraft => ({
  key: nextKey(),
  heading: '',
  paragraphs: '',
  prompts: '',
});
export const emptySource = (): SourceDraft => ({ key: nextKey(), title: '', url: '' });
export const emptyLink = (): LinkDraft => ({ key: nextKey(), label: '', href: '' });
export const emptyCertification = (): CertificationDraft => ({
  key: nextKey(),
  name: '',
  issuer: '',
  issuedAt: '',
  expiresAt: '',
  credentialId: '',
  url: '',
  pdf: '',
  visible: true,
});

/**
 * The scene a draft suggests: from its category, else from the number it will show, which is
 * the typed Note number when set and the automatic position otherwise. The picker's
 * "Suggested" caption and the re-suggestion on Category or Note number edits (until a cover
 * is chosen) both use this, so they always agree.
 */
export function draftSuggestedScene(
  draft: Pick<ResearchDraft, 'category' | 'noteNumber'>,
  automatic: number,
) {
  const custom = draft.noteNumber.trim() ? Number(draft.noteNumber) : undefined;
  return suggestedScene(draft.category, Number(noteNumber({ noteNumber: custom }, automatic)));
}

export function researchToDraft(record?: Research, number = 1): ResearchDraft {
  return {
    id: record?.id ?? '',
    slug: record?.slug ?? '',
    title: record?.title ?? '',
    summary: record?.summary ?? '',
    category: record?.category ?? '',
    tags: record?.tags.join(', ') ?? '',
    publishedAt: record?.publishedAt ?? today(),
    updatedAt: record?.updatedAt ?? '',
    status: record?.status ?? 'draft',
    featuredOrder: record?.featuredOrder?.toString() ?? '',
    noteNumber: record?.noteNumber?.toString() ?? '',
    // New notes start with the scene suggested for their (still empty) category and number.
    cover: record ? record.cover : { type: 'scene', scene: suggestedScene('', number).id },
    question: record?.question ?? '',
    sections: record?.sections.map((section) => ({
      key: nextKey(),
      heading: section.heading,
      paragraphs: joinParagraphs(section.paragraphs),
      body: section.body,
      prompts: (section.prompts ?? []).join('\n'),
    })) ?? [emptySection()],
    sources: record?.sources.map((source) => ({ key: nextKey(), ...source })) ?? [],
    download: record?.download ?? '',
    attachments: record?.attachments ?? [],
    linkedin: Boolean(record?.linkedin),
    linkedinCaption: record?.linkedin?.caption ?? '',
  };
}
/** Converts a draft into a candidate record. The server validates the result. */
export function draftToResearch(draft: ResearchDraft) {
  const order = draft.featuredOrder.trim();
  return {
    id: draft.id,
    slug: draft.slug.trim(),
    title: draft.title,
    summary: draft.summary,
    category: draft.category,
    tags: splitTags(draft.tags),
    publishedAt: draft.publishedAt.trim(),
    updatedAt: optional(draft.updatedAt),
    status: draft.status,
    featuredOrder: order === '' ? undefined : Number(order),
    cover: draft.cover,
    noteNumber: draft.noteNumber.trim() ? Number(draft.noteNumber) : undefined,
    question: draft.question,
    sections: draft.sections.map((section) => {
      const prompts = splitLines(section.prompts);
      return {
        heading: section.heading,
        paragraphs: section.body ? [] : splitParagraphs(section.paragraphs),
        body: section.body,
        prompts: prompts.length ? prompts : undefined,
      };
    }),
    sources: draft.sources
      .filter((source) => source.title.trim() || source.url.trim())
      .map((source) => ({ title: source.title, url: source.url.trim() })),
    download: optional(draft.download),
    attachments: draft.attachments,
    linkedin: draft.linkedin ? { caption: draft.linkedinCaption } : undefined,
  };
}
export function profileToDraft(profile: Profile): ProfileDraft {
  return {
    about: profileAbout(profile),
    contact: { ...profileContact(profile), email: profile.contact?.email ?? '' },
    displayName: profile.displayName,
    monogram: profile.monogram,
    logo: profile.logo ?? 'mark',
    role: profile.role,
    portfolioTitle: profile.portfolioTitle ?? profile.displayName,
    headline: profile.headline,
    headlineAccent: profile.headlineAccent ?? '',
    intro: profile.intro,
    researchLead: profile.researchLead ?? 'The numbers are the beginning.',
    researchAccent: profile.researchAccent ?? 'The questions come next.',
    modelHeading: profile.modelHeading ?? '',
    modelText: profile.modelText ?? '',
    bio: joinParagraphs(profile.bio),
    approved: !profile.isPlaceholder,
    contactLinks: profile.contactLinks.map((link) => ({ key: nextKey(), ...link })),
    resume: profile.resume ?? '',
    resumeLabel: profile.resumeLabel ?? 'View résumé',
    resumeVisible: profile.resumeVisible,
    resumeUpdatedAt: profile.resumeUpdatedAt ?? '',
    certifications: profile.certifications.map((item) => ({
      key: nextKey(),
      ...item,
      issuedAt: item.issuedAt ?? '',
      expiresAt: item.expiresAt ?? '',
      credentialId: item.credentialId ?? '',
      url: item.url ?? '',
      pdf: item.pdf ?? '',
    })),
  };
}
export function draftToProfile(draft: ProfileDraft) {
  return {
    displayName: draft.displayName,
    monogram: draft.monogram,
    // The mark is the default, so only the non-default choice is saved.
    logo: draft.logo === 'mark' ? undefined : draft.logo,
    role: draft.role,
    portfolioTitle: draft.portfolioTitle === draft.displayName ? undefined : draft.portfolioTitle,
    headline: draft.headline,
    headlineAccent: optional(draft.headlineAccent),
    intro: draft.intro,
    researchLead:
      draft.researchLead === 'The numbers are the beginning.' ? undefined : draft.researchLead,
    researchAccent:
      draft.researchAccent === 'The questions come next.' ? undefined : draft.researchAccent,
    modelHeading: optional(draft.modelHeading),
    modelText: optional(draft.modelText),
    bio: splitParagraphs(draft.bio),
    isPlaceholder: !draft.approved,
    contactLinks: draft.contactLinks
      .filter((link) => link.label.trim() || link.href.trim())
      .map((link) => ({ label: link.label, href: link.href.trim() })),
    resume: optional(draft.resume),
    resumeLabel: draft.resumeLabel === 'View résumé' ? undefined : optional(draft.resumeLabel),
    resumeVisible: draft.resumeVisible,
    // The date describes the résumé, so it is dropped with it.
    resumeUpdatedAt: optional(draft.resume) ? optional(draft.resumeUpdatedAt) : undefined,
    certifications: draft.certifications
      .filter((item) => item.name.trim() || item.issuer.trim())
      .map((item) => ({
        name: item.name,
        issuer: item.issuer,
        issuedAt: optional(item.issuedAt),
        expiresAt: optional(item.expiresAt),
        credentialId: optional(item.credentialId),
        url: optional(item.url),
        pdf: optional(item.pdf),
        visible: item.visible,
      })),
    about:
      JSON.stringify(draft.about) === JSON.stringify(aboutDefaults)
        ? undefined
        : {
            ...draft.about,
            principles: draft.about.principles.map((p) => p.trim()).filter(Boolean),
          },
    contact:
      !draft.contact.email.trim() &&
      Object.entries(contactDefaults).every(
        ([key, value]) => draft.contact[key as keyof typeof contactDefaults] === value,
      )
        ? undefined
        : { ...draft.contact, email: optional(draft.contact.email) },
  };
}

// Text areas hold whole lists (one tag, paragraph, or prompt per entry), so an issue
// at `sections.0.paragraphs.2` belongs to the `sections.0.paragraphs` field.
const textLists = new Set(['tags', 'paragraphs', 'prompts', 'bio']);
export function issueField(path: string) {
  const parts = path.split('.');
  if (parts[0] === 'sections' && parts[2] === 'body') return `sections.${parts[1]}.paragraphs`;
  if (parts[0] === 'about' && parts[1] === 'principles') return 'about.principles';
  if (parts.length > 1 && /^\d+$/.test(parts.at(-1)!) && textLists.has(parts.at(-2)!)) parts.pop();
  return parts.join('.');
}
export const fieldId = (field: string) => `field-${field.replaceAll('.', '-')}`;

const labels: Record<string, string> = {
  id: 'ID',
  slug: 'URL slug',
  title: 'Title',
  summary: 'Summary',
  category: 'Category',
  tags: 'Tags',
  publishedAt: 'Published date',
  updatedAt: 'Updated date',
  status: 'Status',
  noteNumber: 'Note number',
  featuredOrder: 'Home page selection',
  question: 'Opening line',
  sections: 'Sections',
  heading: 'Heading',
  paragraphs: 'Paragraphs',
  prompts: 'Prompts',
  sources: 'Sources',
  url: 'URL',
  download: 'Download',
  attachments: 'Sheets & models',
  linkedin: 'LinkedIn caption',
  embedUrl: 'Embed link',
  originalUrl: 'Original workbook link',
  displayName: 'Name',
  monogram: 'Monogram',
  logo: 'Logo',
  role: 'Role',
  portfolioTitle: 'Portfolio title',
  headline: 'Headline',
  headlineAccent: 'Headline accent',
  intro: 'Introduction',
  researchLead: 'Research introduction, first line',
  researchAccent: 'Research introduction, second line',
  modelHeading: 'Painting heading',
  modelText: 'Painting text',
  bio: 'Biography',
  isPlaceholder: 'Approval',
  contactLinks: 'Contact links',
  label: 'Label',
  href: 'Link',
  resume: 'Résumé',
  resumeLabel: 'Résumé link label',
  resumeUpdatedAt: 'Résumé updated',
  certifications: 'Certifications',
  name: 'Name',
  issuer: 'Issuer',
  issuedAt: 'Issue date',
  expiresAt: 'Expiry date',
  credentialId: 'Credential ID',
  pdf: 'Certification PDF',
  visible: 'Visible',
};
const coverLabels: Record<string, string> = {
  scene: 'Scene',
  imageId: 'Image',
  crop: 'Image crop',
  unsplash: 'Unsplash photo',
  dither: 'Dither',
};
const listItems: Record<string, string> = {
  sections: 'Section',
  sources: 'Source',
  contactLinks: 'Contact link',
  certifications: 'Certification',
  attachments: 'Sheet',
};
export function describeField(field: string) {
  const [first, index, child] = field.split('.');
  if (first === 'about' || first === 'contact')
    return `${first === 'about' ? 'About' : 'Contact'} · ${index === 'email' ? 'Email' : index === 'intro' ? 'Introduction' : index === 'principles' ? 'Principles' : index === 'accent' ? 'Heading accent' : index === 'emailLabel' ? 'Email link label' : index === 'emailSubject' ? 'Email subject' : (index ?? 'Section')}`;
  if (first === 'cover')
    return `Cover artwork${index ? ` · ${coverLabels[index] ?? 'Image'}` : ''}`;
  if (listItems[first] && index !== undefined)
    return `${listItems[first]} ${Number(index) + 1}${child ? ` · ${labels[child] ?? child}` : ''}`;
  return labels[first] ?? (first || 'Record');
}
export function groupIssues(issues: ContentIssue[]) {
  const map = new Map<string, string[]>();
  for (const issue of issues) {
    const field = issueField(issue.path);
    map.set(field, [...(map.get(field) ?? []), issue.message]);
  }
  return map;
}
