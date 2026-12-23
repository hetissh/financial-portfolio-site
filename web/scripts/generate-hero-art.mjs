// Builds the home stage sprite from a photograph of The School of Athens.
// Usage: node scripts/generate-hero-art.mjs PATH-TO-PAINTING. The result is committed; rerun it only
// to change the art. The photograph itself is large and is not kept in the repository.
import sharp from 'sharp';

const source = process.argv[2];
if (!source) throw new Error('Provide the path of the painting to convert.');
const OUTPUT = 'public/images/working-papers/school-of-athens-full.png';

// Whole blocks only: 60 x 34 blocks of 16 px, close to 16:9 so wide screens crop very little.
const BLOCK = 16;
const COLUMNS = 60;
const ROWS = 34;
const WIDTH = COLUMNS * BLOCK;
const HEIGHT = ROWS * BLOCK;
const FRAMES = 10;
/** Rows of blocks over which the top and bottom edges break up. */
const EDGE = 7;
/** Share of the painting's height skipped at the top, where the vault's frame crowds the scene. */
const TOP = 0.075;
/** How much each edge block's threshold sways through one loop; larger means more change. */
const SWAY = 0.2;
/** Above 1 darkens the midtones, so white words stay readable over the pale walls. */
const GAMMA = 2.1;

const INK = 0;
const PAPER = 1;
const CLEAR = 2;

const { width, height } = await sharp(source).metadata();
const cropHeight = Math.round((width * HEIGHT) / WIDTH);
const top = Math.round(height * TOP);
if (top + cropHeight > height) throw new Error('The painting is too wide for this crop.');
const grey = await sharp(source)
  .extract({ left: 0, top, width, height: cropHeight })
  .resize(WIDTH, HEIGHT, { kernel: 'lanczos3' })
  .removeAlpha()
  .greyscale()
  .normalise()
  // Crisp outlines survive the cut to two colours; the painting's own light does the rest.
  .sharpen({ sigma: 1.2, m1: 1, m2: 3 })
  .raw()
  .toBuffer();

/** Floyd-Steinberg dither to ink or paper, alternating direction so no stripes build up. */
const levels = Float32Array.from(grey, (value) => (value / 255) ** GAMMA);
const picture = new Uint8Array(WIDTH * HEIGHT);
const spread = (x, y, error) => {
  if (x >= 0 && x < WIDTH && y < HEIGHT) levels[y * WIDTH + x] += error;
};
for (let y = 0; y < HEIGHT; y++) {
  const step = y % 2 ? -1 : 1;
  for (let count = 0; count < WIDTH; count++) {
    const x = step === 1 ? count : WIDTH - 1 - count;
    const index = y * WIDTH + x;
    const bit = levels[index] >= 0.5 ? PAPER : INK;
    picture[index] = bit;
    const error = (levels[index] - bit) / 16;
    spread(x + step, y, error * 7);
    spread(x - step, y + 1, error * 3);
    spread(x, y + 1, error * 5);
    spread(x + step, y + 1, error);
  }
}

/** A repeatable value from 0 to 1 for a block, so rebuilding gives the same file. */
function noise(column, row, salt) {
  let hash = (column * 73856093) ^ (row * 19349663) ^ (salt * 83492791);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

function visible(column, row, frame) {
  const depth = Math.min(row, ROWS - 1 - row);
  if (depth >= EDGE) return true;
  const phase = (frame / FRAMES + noise(column, row, 2)) * Math.PI * 2;
  // A sine sway makes the last frame lead back into the first.
  return noise(column, row, 1) + Math.sin(phase) * SWAY < (depth + 0.5) / EDGE;
}

const sheet = Buffer.alloc(WIDTH * FRAMES * HEIGHT * 4);
const colours = { [INK]: [15, 23, 48, 255], [PAPER]: [247, 248, 251, 255], [CLEAR]: [0, 0, 0, 0] };
for (let frame = 0; frame < FRAMES; frame++)
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) {
      const shown = visible(Math.floor(x / BLOCK), Math.floor(y / BLOCK), frame);
      const colour = shown ? picture[y * WIDTH + x] : CLEAR;
      sheet.set(colours[colour], (y * WIDTH * FRAMES + frame * WIDTH + x) * 4);
    }
await sharp(sheet, { raw: { width: WIDTH * FRAMES, height: HEIGHT, channels: 4 } })
  .png({ palette: true, colours: 4, dither: 0, effort: 10 })
  .toFile(OUTPUT);
const ink = picture.reduce((count, bit) => count + (bit === INK ? 1 : 0), 0) / picture.length;
console.log(
  `Wrote ${OUTPUT}: ${FRAMES} frames of ${WIDTH}x${HEIGHT}, ${Math.round(ink * 100)}% ink.`,
);
