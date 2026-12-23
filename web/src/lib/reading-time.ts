// Estimates a note's reading time from its own words.
import type { Research } from './content-schema';
import type { RichNode } from './rich-content';

/** A steady pace for prose with figures; the result is an estimate, shown in whole minutes. */
const WORDS_PER_MINUTE = 200;

const richText = (node: RichNode): string =>
  [node.text ?? '', ...(node.content ?? []).map(richText)].join(' ');

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Whole minutes to read the question, section headings, text and prompts; never less than one. */
export function readingMinutes(note: Pick<Research, 'question' | 'sections'>): number {
  const text = [
    note.question,
    ...note.sections.flatMap((section) => [
      section.heading,
      // A rich body replaces the plain paragraphs on the page, so only one of them is counted.
      section.body ? richText(section.body.doc) : section.paragraphs.join(' '),
      ...(section.prompts ?? []),
    ]),
  ].join(' ');
  return Math.max(1, Math.round(countWords(text) / WORDS_PER_MINUTE));
}
