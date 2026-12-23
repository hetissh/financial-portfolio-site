// Generates the link-preview picture from the home hero's art.
import sharp from 'sharp';

// The picture carries no words or logo on purpose. Profile edits reach the live site without a
// build, so anything drawn here from the profile would go stale; messaging apps show the saved
// title and description beside the picture.
// The hero sprite holds ten 960 x 544 frames; this is the first, trimmed to the preview shape.
const frame = { left: 0, top: 20, width: 960, height: 504 };
// A whole-number scale keeps every dither dot square. Keep the size in step with src/lib/share-card.ts.
const scale = 2;

const art = await sharp('public/images/working-papers/school-of-athens-full.png')
  .extract(frame)
  .flatten({ background: '#0f1730' })
  .png()
  .toBuffer();
await sharp(art)
  .resize(frame.width * scale, frame.height * scale, { kernel: 'nearest' })
  .png({ palette: true, colours: 4, dither: 0, compressionLevel: 9 })
  .toFile('public/share-card.png');
console.log('Generated link preview image.');
