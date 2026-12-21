// Generates a Working Papers social card using the saved identity and supplied artwork.
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

const profile = JSON.parse(readFileSync('src/content/profile.json', 'utf8'));
const escape = (value) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character],
  );

// Bound the social-card copy so long saved titles still fit the fixed image canvas.
function excerpt(value, limit) {
  const characters = Array.from(value);
  return escape(characters.length > limit ? `${characters.slice(0, limit - 1).join('')}…` : value);
}

const title = excerpt(profile.portfolioTitle ?? profile.displayName, 68);
const role = excerpt(profile.role, 74);
// The default mark is supplied artwork, so it is composited as an image rather than drawn as text.
const useMark = profile.logo !== 'monogram';
const mark = useMark
  ? ''
  : `<text x="76" y="103" font-size="29">${escape(profile.monogram)}</text>`;
const artwork = await sharp('public/images/working-papers/still-life.png')
  .resize(420, 480, { kernel: 'nearest' })
  .png()
  .toBuffer();
const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <rect width="1200" height="630" fill="#f7f8fb"/>
    <path d="M48 0V630M1152 0V630M0 128H1200" stroke="#dde2ec"/>
    <rect x="699" y="68" width="448" height="508" fill="#fff" stroke="#dde2ec" rx="10"/>
    <g fill="#0f1730" font-family="Georgia, serif">
      ${mark}
      <text x="76" y="551" font-size="20" font-family="sans-serif" fill="#5f6780">${role}</text>
    </g>
  </svg>`;
// Sharp wraps the saved title inside the left column, including long words.
const titleImage = await sharp({
  text: {
    text: `<span foreground="#0f1730">${title}</span>`,
    font: 'Georgia 64',
    width: 590,
    height: 320,
    wrap: 'word-char',
    rgba: true,
  },
})
  .png()
  .toBuffer();
await sharp(Buffer.from(svg))
  .composite([
    // Native 80×72 size keeps the one-bit edges crisp; it sits where the text mark did.
    ...(useMark ? [{ input: 'public/images/brand/logo-mark.png', top: 36, left: 70 }] : []),
    { input: artwork, top: 82, left: 713 },
    { input: titleImage, top: 172, left: 76 },
  ])
  .png()
  .toFile('public/social.png');
console.log('Generated social preview image.');
