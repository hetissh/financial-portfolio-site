// Derives public About and Contact presentation from saved profile data.
import type { Profile } from './content-schema';
export const aboutDefaults = {
  label: '02 / THE PERSON BEHIND THE NOTES',
  heading: 'Curiosity is\nthe',
  accent: 'starting point.',
  principles: ['Question the obvious.', 'Follow the evidence.', 'Make the complex clear.'],
};
/**
 * The 'Get in touch' line when the saved Contact introduction is empty or absent: the design's
 * sentence. It is also the editor's starting value, so admin and site show the same words.
 */
export const contactIntroFallback = 'For questions about the research, collaboration or roles.';
export const contactDefaults = {
  label: '03 / KEEP THE CONVERSATION GOING',
  heading: 'Good questions\ndeserve',
  accent: 'good company.',
  intro: contactIntroFallback,
  emailLabel: 'Email me',
  emailSubject: 'Hello from your research notebook',
};
export const profileAbout = (profile: Profile) => ({ ...aboutDefaults, ...profile.about });
export const profileContact = (profile: Profile) => ({ ...contactDefaults, ...profile.contact });
/** The public contact band's introduction: the saved line, or the design sentence when empty. */
export const contactIntro = (profile: Profile) =>
  profile.contact?.intro?.trim() || contactIntroFallback;
// Older profiles keep their public identity until the new home copy is saved in admin.
export const profileJourney = (profile: Profile) => ({
  title: profile.portfolioTitle ?? profile.displayName,
  description: profile.intro,
  researchLead: profile.researchLead ?? 'The numbers are the beginning.',
  researchAccent: profile.researchAccent ?? 'The questions come next.',
});
export function contactEmailHref(email: string, subject: string) {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}
