// Draws a wide one-bit banner for each card scene, so a note opens on the cover its card shows.
// Run it after changing a drawing: node scripts/generate-note-banners.mjs
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const WIDTH = 720;
const HEIGHT = 180;
const INK = [15, 23, 48];
const PAPER = [247, 248, 251];
// Subjects are drawn in the 180 x 112 coordinates of the card scenes, then enlarged around the
// point where the wall meets the floor, so they stand on the banner's floor.
const SCENE_CENTRE = 90;
const SCENE_HORIZON = 77;
const HORIZON = 118;
const SUBJECT_SCALE = 1.45;
const output = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../public/images/working-papers/note-banners',
);

/** Grey level 0 (ink) to 1 (paper); the dither turns it into a density of dots. */
const grey = (level) => {
  const value = Math.round(level * 255);
  return `rgb(${value},${value},${value})`;
};
const shape = (tag, attributes) =>
  `<${tag} ${Object.entries(attributes)
    .map(([name, value]) => `${name}="${value}"`)
    .join(' ')}/>`;
const outline = { stroke: '#000', 'stroke-width': 1.1 };
const rect = (x, y, width, height, level, extra = outline) =>
  shape('rect', { x, y, width, height, fill: grey(level), ...extra });
const polygon = (points, level, extra = outline) =>
  shape('polygon', { points, fill: grey(level), 'stroke-linejoin': 'round', ...extra });
const line = (x1, y1, x2, y2, width = 1.1) =>
  shape('line', { x1, y1, x2, y2, stroke: '#000', 'stroke-width': width });
const ellipse = (cx, cy, rx, ry, level, extra = outline) =>
  shape('ellipse', { cx, cy, rx, ry, fill: grey(level), ...extra });
const curve = (d, extra = outline) => shape('path', { d, fill: 'none', ...extra });
const shadow = (cx, cy, rx, ry) => ellipse(cx, cy, rx, ry, 0.3, {});
const ball = (cx, cy, radius) =>
  shape('circle', { cx, cy, r: radius, fill: 'url(#ball)', ...outline });

function brickWall() {
  const rows = [];
  for (let row = 0; row * 23 < HORIZON; row += 1) {
    const y = row * 23;
    rows.push(rect(0, y, WIDTH, 1, 0.5, {}));
    for (let x = row % 2 ? 0 : 23; x < WIDTH; x += 46) rows.push(rect(x, y, 1, 23, 0.5, {}));
  }
  return `${shape('rect', { width: WIDTH, height: HORIZON, fill: 'url(#wall)' })}${rows.join('')}`;
}

function chequeredFloor() {
  const depths = [HORIZON + 3, 125, 130, 137, 146, 158, 174, 196];
  const vanishing = { x: WIDTH / 2, y: 62 };
  const at = (column, y) =>
    vanishing.x + (column * 62 * (y - vanishing.y)) / (HEIGHT - vanishing.y);
  const tiles = [];
  for (let row = 0; row < depths.length - 1; row += 1)
    for (let column = -16; column < 16; column += 1) {
      if ((row + column) % 2) continue;
      const [near, far] = [depths[row + 1], depths[row]];
      tiles.push(
        polygon(
          `${at(column, far)},${far} ${at(column + 1, far)},${far} ${at(column + 1, near)},${near} ${at(column, near)},${near}`,
          0.45,
          {},
        ),
      );
    }
  return `${rect(0, HORIZON, WIDTH, HEIGHT - HORIZON, 0.98, {})}${tiles.join('')}${rect(0, HORIZON - 3, WIDTH, 6, 0.3, {})}`;
}

const digits = {
  0: '111101101101111',
  1: '010110010010111',
  2: '111001111100111',
  3: '111001111001111',
  4: '101101111001001',
  5: '111100111001111',
  6: '111100111101111',
  7: '111001001001001',
  8: '111101111101111',
  9: '111101111001111',
};
/** Pixel numerals, so the square never depends on which fonts the machine has. */
function numeral(value, cx, cy) {
  // Two output pixels per dot, starting on a whole pixel, so equal digits look equal.
  const unit = 2 / SUBJECT_SCALE;
  const snap = (at, centre) => Math.round((at - centre) * SUBJECT_SCALE) / SUBJECT_SCALE + centre;
  const text = String(value);
  const left = snap(cx - ((text.length * 4 - 1) * unit) / 2, SCENE_CENTRE);
  const top = snap(cy - 2.5 * unit, SCENE_HORIZON);
  return [...text]
    .flatMap((digit, index) =>
      [...digits[digit]].map((bit, cell) =>
        bit === '1'
          ? rect(
              left + (index * 4 + (cell % 3)) * unit,
              top + Math.floor(cell / 3) * unit,
              unit,
              unit,
              0,
              {},
            )
          : '',
      ),
    )
    .join('');
}

const pan = (x, y) =>
  `${line(x, y - 24, x - 9, y)}${line(x, y - 24, x + 9, y)}${shape('path', { d: `M${x - 12} ${y}H${x + 12}Q${x + 8} ${y + 5} ${x} ${y + 5}T${x - 12} ${y}Z`, fill: grey(0.25), ...outline })}`;

/** Each subject repeats its card scene; the ids match `sceneArtwork` in src/lib/artwork.ts. */
const subjects = {
  balance: () =>
    shape('path', {
      d: 'M58 74V26A32 32 0 0 1 122 26V74Z',
      fill: grey(0.72),
      ...outline,
    }) +
    line(90, 21, 90, 37, 2) +
    line(64, 39, 116, 34, 1.8) +
    pan(64, 64) +
    pan(116, 59),
  hourglass: () =>
    shadow(90, 88, 27, 6) +
    rect(73, 18, 34, 66, 0.96) +
    polygon('77,23 103,23 91,49 103,80 77,80 89,49', 0.96) +
    polygon('82,33 98,33 90,49', 0.35, {}) +
    polygon('79,80 82,65 98,65 101,80', 0.3, {}) +
    rect(72, 17, 36, 4, 0.2) +
    rect(72, 80, 36, 4, 0.2) +
    line(73.5, 18, 73.5, 84, 2) +
    line(106.5, 18, 106.5, 84, 2),
  polyhedron: () =>
    shadow(72, 91, 36, 8) +
    shadow(132, 93, 24, 6) +
    polygon('55,39 72,34 102,34 103,55 91,88 74,100 47,87 40,74', 0.42) +
    polygon('55,39 72,34 102,34 66,49', 0.55) +
    polygon('66,49 102,34 103,55 91,88 74,100', 0.35) +
    line(66, 49, 74, 100, 1.8) +
    line(55, 39, 66, 49, 1.8) +
    line(66, 49, 102, 34, 1.8) +
    ball(131, 75, 17),
  coins: () =>
    shadow(90, 93, 34, 7) +
    Array.from({ length: 11 }, (_, index) => {
      const y = 86 - index * 4;
      return (
        rect(68 + (index % 3 === 1 ? 1 : 0), y - 2, 44, 4, index % 2 ? 0.95 : 0.7) +
        curve(`M68 ${y + 2}Q90 ${y + 6} 112 ${y + 2}`)
      );
    }).join('') +
    ellipse(90, 44, 22, 4.5, 0.97),
  dividers: () =>
    shadow(90, 94, 40, 6) +
    curve('M62 76Q90 50 118 76') +
    line(89, 26, 63, 92, 3) +
    line(91, 26, 117, 92, 3) +
    shape('circle', {
      cx: 90,
      cy: 22,
      r: 4.5,
      fill: grey(0.97),
      stroke: '#000',
      'stroke-width': 1.8,
    }),
  steps: () =>
    ball(47, 24, 6.5) +
    rect(38, 31, 22, 48, 0.88) +
    rect(60, 42, 23, 37, 0.74) +
    rect(83, 53, 22, 26, 0.66) +
    rect(105, 64, 22, 15, 0.56) +
    line(60, 45, 83, 45) +
    line(83, 56, 105, 56) +
    line(105, 67, 127, 67) +
    line(38, 79, 150, 79),
  books: () =>
    shadow(90, 93, 40, 6) +
    rect(53, 71, 75, 11, 0.55) +
    rect(58, 60, 64, 11, 0.95) +
    rect(55, 49, 70, 11, 0.42) +
    rect(61, 38, 58, 11, 0.95) +
    rect(59, 27, 62, 11, 0.55) +
    line(63, 65.5, 117, 65.5, 0.8) +
    line(66, 43.5, 114, 43.5, 0.8),
  'magic-square': () =>
    line(67, 68, 62, 94, 2) +
    line(113, 68, 118, 94, 2) +
    rect(64, 17, 52, 52, 0.99, { stroke: '#000', 'stroke-width': 2 }) +
    [30, 43, 56].map((y) => line(64, y, 116, y)).join('') +
    [77, 90, 103].map((x) => line(x, 17, x, 69)).join('') +
    // Dürer's square: every row, column and diagonal adds up to 34, and 1514 dates the print.
    [16, 3, 2, 13, 5, 10, 11, 8, 9, 6, 7, 12, 4, 15, 14, 1]
      .map((value, index) =>
        numeral(value, 70.5 + (index % 4) * 13, 23.5 + Math.floor(index / 4) * 13),
      )
      .join(''),
  bank: () =>
    rect(48, 40, 84, 36, 0.6, {}) +
    Array.from({ length: 6 }, (_, index) => rect(49 + index * 15.2, 39, 6, 38, 0.98)).join('') +
    rect(43, 31, 94, 8, 0.7) +
    polygon('90,10 43,31 137,31', 0.62) +
    rect(37, 76, 106, 5, 0.5),
};

function drawing(subject) {
  const place = `translate(${WIDTH / 2} ${HORIZON}) scale(${SUBJECT_SCALE}) translate(${-SCENE_CENTRE} ${-SCENE_HORIZON})`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
    <defs>
      <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${grey(0.94)}"/><stop offset="1" stop-color="${grey(0.84)}"/>
      </linearGradient>
      <radialGradient id="ball" cx="0.35" cy="0.32" r="0.75">
        <stop offset="0.2" stop-color="${grey(1)}"/><stop offset="1" stop-color="${grey(0.2)}"/>
      </radialGradient>
    </defs>
    ${brickWall()}${chequeredFloor()}
    <g transform="${place}">${subject()}</g>
  </svg>`);
}

/** Floyd-Steinberg in alternating directions: two colours only, like the rest of the art. */
function dither(levels) {
  const pixels = Buffer.alloc(WIDTH * HEIGHT * 3);
  for (let y = 0; y < HEIGHT; y += 1) {
    const step = y % 2 ? -1 : 1;
    for (let index = 0; index < WIDTH; index += 1) {
      const x = step === 1 ? index : WIDTH - 1 - index;
      const at = y * WIDTH + x;
      const lit = levels[at] >= 0.5;
      const error = levels[at] - (lit ? 1 : 0);
      const spread = (dx, dy, share) => {
        const column = x + dx * step;
        if (column >= 0 && column < WIDTH && y + dy < HEIGHT)
          levels[(y + dy) * WIDTH + column] += error * share;
      };
      spread(1, 0, 7 / 16);
      spread(-1, 1, 3 / 16);
      spread(0, 1, 5 / 16);
      spread(1, 1, 1 / 16);
      pixels.set(lit ? PAPER : INK, at * 3);
    }
  }
  return pixels;
}

mkdirSync(output, { recursive: true });
for (const [id, subject] of Object.entries(subjects)) {
  const raw = await sharp(drawing(subject)).greyscale().raw().toBuffer();
  await sharp(dither(Float32Array.from(raw, (value) => value / 255)), {
    raw: { width: WIDTH, height: HEIGHT, channels: 3 },
  })
    .png({ palette: true, colours: 2, dither: 0 })
    .toFile(path.join(output, `${id}.png`));
}
console.log(`Drew ${Object.keys(subjects).length} note banners.`);
