// Describes the title and picture that messaging apps show when someone shares a link.
import type { Profile } from './content-schema';
import { profileJourney } from './profile-sections';

/** The site's title in tabs and link previews: the saved portfolio title and role. */
export const siteTitle = (profile: Profile) => `${profileJourney(profile).title} — ${profile.role}`;

/**
 * Written by scripts/generate-social.mjs. Messaging apps cache previews by picture address, so
 * rename the file here and in that script whenever its artwork changes.
 */
export const shareCard = {
  url: '/share-card.png',
  width: 1920,
  height: 1008,
  alt: 'Raphael’s School of Athens drawn in white dots on navy.',
};
