// Validates saved content and asset references before a build.
import { loadContent } from '../src/lib/content';
import { HOME_PAGE_LIMIT, onHomePage } from '../src/lib/home-selection';
const { profile, research, mode } = loadContent();
console.log(
  `Validated ${profile.displayName}: ${research.length} visible research notes (${mode}).`,
);
// Content saved before the cap may tick more notes than the home page shows. That stays valid
// (the build must not fail on stored data); say which notes win so the owner can untick the rest.
const ticked = research.filter(onHomePage).length;
if (ticked > HOME_PAGE_LIMIT)
  console.log(
    `Note: ${ticked} visible notes are ticked for the home page. Selected research shows the ${HOME_PAGE_LIMIT} with the lowest featuredOrder; untick the others in Admin → Overview.`,
  );
