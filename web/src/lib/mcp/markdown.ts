// Turns the Markdown an agent writes into the editor's rich text. Only formatting the article
// can show is accepted; anything else is refused by name rather than silently dropped.
import { marked, type Token, type Tokens } from 'marked';
import type { RichDocument, RichMark, RichNode } from '@/lib/rich-content';

/** Markdown the article cannot show. The message goes back to the agent. */
export class MarkdownError extends Error {}

const unsupported = (type: string) =>
  new MarkdownError(
    `Markdown "${type}" is not supported. Use paragraphs, ### and #### headings, lists, bold, italic and links.`,
  );

function inline(tokens: Token[] | undefined, marks: RichMark[] = []): RichNode[] {
  return (tokens ?? []).flatMap((token): RichNode[] => {
    switch (token.type) {
      case 'text':
      case 'escape': {
        if ('tokens' in token && token.tokens?.length) return inline(token.tokens, marks);
        // A single line break inside a paragraph is only a space in Markdown.
        const text = String(token.text).replace(/\s*\n\s*/g, ' ');
        return text ? [{ type: 'text', text, ...(marks.length ? { marks } : {}) }] : [];
      }
      case 'strong':
        return inline(token.tokens, [...marks, { type: 'bold' }]);
      case 'em':
        return inline(token.tokens, [...marks, { type: 'italic' }]);
      case 'link':
        return inline(token.tokens, [...marks, { type: 'link', attrs: { href: token.href } }]);
      case 'br':
        return [{ type: 'hardBreak' }];
      default:
        throw unsupported(token.type);
    }
  });
}

function listItem(item: Tokens.ListItem): RichNode {
  if (item.task) throw unsupported('task list');
  const content = item.tokens.flatMap((token): RichNode[] => {
    if (token.type === 'space') return [];
    if (token.type === 'text' || token.type === 'paragraph')
      return [{ type: 'paragraph', content: inline(token.tokens ?? [token]) }];
    if (token.type === 'list') return [list(token as Tokens.List)];
    throw unsupported(`${token.type} inside a list`);
  });
  // The editor expects every list item to open with a paragraph.
  return {
    type: 'listItem',
    content: content[0]?.type === 'paragraph' ? content : [{ type: 'paragraph' }, ...content],
  };
}

function list(token: Tokens.List): RichNode {
  return {
    type: token.ordered ? 'orderedList' : 'bulletList',
    ...(token.ordered ? { attrs: { start: Number(token.start) || 1 } } : {}),
    content: token.items.map(listItem),
  };
}

export function markdownToDocument(markdown: string): RichDocument {
  const content = marked.lexer(markdown).flatMap((token): RichNode[] => {
    switch (token.type) {
      case 'space':
        return [];
      case 'paragraph':
        return [{ type: 'paragraph', content: inline(token.tokens) }];
      case 'heading':
        // The section title is the level above, so only two levels exist inside it.
        return [
          {
            type: 'heading',
            attrs: { level: token.depth <= 3 ? 3 : 4 },
            content: inline(token.tokens),
          },
        ];
      case 'list':
        return [list(token as Tokens.List)];
      default:
        throw unsupported(token.type);
    }
  });
  return { version: 1, doc: { type: 'doc', content } };
}
