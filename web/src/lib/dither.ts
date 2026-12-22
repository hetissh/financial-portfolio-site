// Turns image pixels into the site's one-bit ink-on-paper look with Atkinson dithering.
// Pure and DOM-free, so the browser renderer and the unit tests share one implementation.

export type DitherGrid = { width: number; height: number };
export type RgbaPixels = { data: ArrayLike<number>; width: number; height: number };
export type DitherLevels = { brightness: number; contrast: number };

/** The two palette entries of every scene bitmap: ink #0f1730 and paper #f7f8fb. */
export const INK = [15, 23, 48] as const;
export const PAPER = [247, 248, 251] as const;
const SHADOW_FLOOR = 0.18;

/**
 * Crops the source to the grid's aspect ratio around its centre (like object-fit: cover),
 * averages each cell's luminance with a box filter and stretches the 1st-99th percentile to
 * the full range above a small shadow floor. The browser's own resampling differs between engines, so the reduction is done
 * here to keep the same input producing the same pixels everywhere.
 */
export function sampleLuminance(source: RgbaPixels, grid: DitherGrid): Float32Array {
  const { data, width, height } = source;
  if (width < 1 || height < 1 || data.length < width * height * 4)
    throw new Error('Invalid image pixels');
  const gridAspect = grid.width / grid.height;
  const cropWidth = Math.min(width, height * gridAspect);
  const cropHeight = cropWidth / gridAspect;
  const left = (width - cropWidth) / 2;
  const top = (height - cropHeight) / 2;
  const levels = new Float32Array(grid.width * grid.height);
  for (let gy = 0; gy < grid.height; gy++) {
    const y0 = Math.min(height - 1, Math.floor(top + (gy * cropHeight) / grid.height));
    const y1 = Math.max(y0 + 1, Math.floor(top + ((gy + 1) * cropHeight) / grid.height));
    for (let gx = 0; gx < grid.width; gx++) {
      const x0 = Math.min(width - 1, Math.floor(left + (gx * cropWidth) / grid.width));
      const x1 = Math.max(x0 + 1, Math.floor(left + ((gx + 1) * cropWidth) / grid.width));
      let sum = 0;
      let count = 0;
      for (let y = y0; y < Math.min(y1, height); y++)
        for (let x = x0; x < Math.min(x1, width); x++) {
          const i = (y * width + x) * 4;
          const alpha = data[i + 3] / 255;
          const luma = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
          // Transparent areas read as paper, the colour they sit on.
          sum += luma * alpha + (1 - alpha);
          count++;
        }
      levels[gy * grid.width + gx] = count ? sum / count : 1;
    }
  }
  return stretchLevels(levels);
}

function stretchLevels(levels: Float32Array) {
  const histogram = new Uint32Array(256);
  for (const value of levels) histogram[Math.round(value * 255)]++;
  const percentile = (fraction: number) => {
    const target = levels.length * fraction;
    let seen = 0;
    for (let bin = 0; bin < 256; bin++) {
      seen += histogram[bin];
      if (seen >= target) return bin / 255;
    }
    return 1;
  };
  const low = percentile(0.01);
  const high = percentile(0.99);
  // A nearly flat image would only amplify noise, so it is left as it is.
  if (high - low < 0.05) return levels;
  // The darkest tone lands just above black: Atkinson clips deep shadows to solid ink, while the
  // scene bitmaps keep texture in theirs. Brightness and contrast can still push it darker.
  return levels.map(
    (value) =>
      SHADOW_FLOOR + (1 - SHADOW_FLOOR) * Math.min(1, Math.max(0, (value - low) / (high - low))),
  );
}

/**
 * Applies brightness (-100..100 shifts by up to half the range) and contrast (-100..100
 * scales around mid-grey from 1/4 to 4 times), then Atkinson-dithers to one bit.
 * Returns 1 for ink and 0 for paper, row by row.
 */
export function ditherLevels(
  levels: Float32Array,
  grid: DitherGrid,
  { brightness, contrast }: DitherLevels,
): Uint8Array {
  const factor = 2 ** (contrast / 50);
  const shift = brightness / 200;
  const buffer = levels.map((value) =>
    Math.min(1, Math.max(0, (value - 0.5) * factor + 0.5 + shift)),
  );
  const bits = new Uint8Array(grid.width * grid.height);
  // Atkinson spreads 6/8 of the error, which keeps highlights clean like the scene bitmaps.
  const neighbours = [
    [1, 0],
    [2, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
    [0, 2],
  ] as const;
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) {
      const i = y * grid.width + x;
      const paper = buffer[i] >= 0.5;
      bits[i] = paper ? 0 : 1;
      const error = (buffer[i] - (paper ? 1 : 0)) / 8;
      for (const [dx, dy] of neighbours) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < grid.width && ny < grid.height) buffer[ny * grid.width + nx] += error;
      }
    }
  return bits;
}

/** Writes ink and paper RGBA pixels for the dithered bits into an ImageData-sized buffer. */
export function paintBits(bits: Uint8Array, target: Uint8ClampedArray) {
  for (let i = 0; i < bits.length; i++) {
    const colour = bits[i] ? INK : PAPER;
    target[i * 4] = colour[0];
    target[i * 4 + 1] = colour[1];
    target[i * 4 + 2] = colour[2];
    target[i * 4 + 3] = 255;
  }
  return target;
}
