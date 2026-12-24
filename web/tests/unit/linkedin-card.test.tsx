// Checks what the LinkedIn card offers each admin in each connection state.
import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { LinkedInCard } from '../../src/components/admin/LinkedInCard';
import type { LinkedInStatus } from '../../src/lib/linkedin/status';

const connection = {
  memberName: 'Example Author',
  connectedBy: 'admin-1',
  expiresAt: '2027-02-20T00:00:00.000Z',
  expired: false,
};
const on: LinkedInStatus = { enabled: true, configured: true, connection: null };
const card = (
  initial: LinkedInStatus | null,
  props: Partial<React.ComponentProps<typeof LinkedInCard>> = {},
) =>
  renderToStaticMarkup(
    <LinkedInCard initial={initial} currentId="admin-1" connectedByName="Admin One" {...props} />,
  );
const buttons = (html: string) =>
  [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((match) =>
    match[1].replace(/<[^>]+>/g, ''),
  );

it('offers only the switch while off', () => {
  expect(buttons(card({ ...on, enabled: false, connection }))).toEqual(['Turn on LinkedIn']);
});

it('offers Connect once on, unless the server is not set up', () => {
  expect(buttons(card(on))).toEqual(['Turn off LinkedIn', 'Connect LinkedIn']);
  const html = card({ ...on, configured: false });
  expect(buttons(html)).toEqual(['Turn off LinkedIn']);
  expect(html).toContain('not set up on the server yet');
});

it('lets only the connecting admin disconnect', () => {
  const own = card({ ...on, connection });
  expect(own).toContain('Connected until 20 Feb 2027');
  expect(buttons(own)).toContain('Disconnect LinkedIn');
  const other = card({ ...on, connection }, { currentId: 'admin-2' });
  expect(other).toContain('connected by Admin One');
  expect(buttons(other)).toEqual(['Turn off LinkedIn', 'Reconnect LinkedIn']);
});

it('shows expiry, sign-in outcomes and a failed load', () => {
  expect(card({ ...on, connection: { ...connection, expired: true } })).toContain('Access expired');
  expect(card(on, { outcome: 'connected' })).toContain('LinkedIn is connected.');
  expect(card(on, { outcome: 'denied' })).toMatch(/role="alert"><p[^>]*>LinkedIn access was not/);
  expect(buttons(card(null))).toEqual([]);
});

it('lists problem posts only while on', () => {
  const attention = [
    { noteId: 'note-01', title: 'A note', state: 'unknown' as const, message: 'Check.', url: null },
  ];
  const html = card(on, { attention });
  expect(html).toContain('Posts that need attention');
  expect(buttons(html)).toContain('It is not on LinkedIn for A note');
  expect(card({ ...on, enabled: false }, { attention })).not.toContain('A note');
});
