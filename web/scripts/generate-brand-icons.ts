// Renders the default brand badge (A⁽ⁿ⁾ outline on the blue shield) to the static tab icons.
// Run from web/ with `npx tsx scripts/generate-brand-icons.ts` after changing the badge geometry;
// the outputs are committed assets, not build products.
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import { badgeSvg, badgeGeometry } from '../src/lib/monogram-icon';
import { logoMark, logoMarkGeometry, logoMarkTransform } from '../src/lib/logo-mark';

const svg = badgeSvg(
  `<path transform="${logoMarkTransform}" d="${logoMarkGeometry.path}" fill="${badgeGeometry.ink}"/>`,
);

// Rasterise from the vector at each size rather than downscaling one bitmap, so small icons stay sharp.
async function render(size: number) {
  return sharp(Buffer.from(svg), { density: Math.max(72, (72 * size) / 64) * 4 })
    .resize(size, size)
    .png()
    .toBuffer();
}

/** Packs PNG payloads into an ICO container (Vista+ readers accept PNG entries directly). */
function ico(images: { size: number; png: Buffer }[]) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = Buffer.alloc(16 * images.length);
  let offset = header.length + entries.length;
  images.forEach(({ size, png }, index) => {
    const entry = index * 16;
    // A 0 byte means 256 px in the ICO format; every size here is smaller.
    entries.writeUInt8(size, entry);
    entries.writeUInt8(size, entry + 1);
    entries.writeUInt8(0, entry + 2);
    entries.writeUInt8(0, entry + 3);
    entries.writeUInt16LE(1, entry + 4);
    entries.writeUInt16LE(32, entry + 6);
    entries.writeUInt32LE(png.length, entry + 8);
    entries.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, entries, ...images.map(({ png }) => png)]);
}

writeFileSync(`public${logoMark.icon}`, await render(64));
const favicon = await Promise.all(
  [16, 32, 48].map(async (size) => ({ size, png: await render(size) })),
);
writeFileSync('public/favicon.ico', ico(favicon));
console.log(`Wrote public${logoMark.icon} and public/favicon.ico`);
