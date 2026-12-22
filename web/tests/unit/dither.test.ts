// Checks that the one-bit dither is deterministic, uses only ink and paper, and honours its levels.
import { describe, expect, it } from 'vitest';
import { ditherLevels, INK, PAPER, paintBits, sampleLuminance } from '../../src/lib/dither';
import { createDitherCache } from '../../src/lib/dither-cache';

const grid = { width: 18, height: 11 };
/** A left-to-right grey ramp, `width` x `height`, as RGBA. */
function ramp(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      data.fill(Math.round((x / (width - 1)) * 255), i, i + 3);
      data[i + 3] = 255;
    }
  return { data, width, height };
}
const inkShare = (bits: Uint8Array) => bits.reduce((sum, bit) => sum + bit, 0) / bits.length;

describe('one-bit dither', () => {
  it('produces the same bits for the same pixels and levels', () => {
    const levels = sampleLuminance(ramp(320, 200), grid);
    const a = ditherLevels(levels, grid, { brightness: 10, contrast: -20 });
    const b = ditherLevels(sampleLuminance(ramp(320, 200), grid), grid, {
      brightness: 10,
      contrast: -20,
    });
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(a.length).toBe(grid.width * grid.height);
  });
  it('keeps a ramp dark on the left and light on the right', () => {
    const bits = ditherLevels(sampleLuminance(ramp(320, 200), grid), grid, {
      brightness: 0,
      contrast: 0,
    });
    const column = (x: number) =>
      Array.from({ length: grid.height }, (_, y) => bits[y * grid.width + x]);
    expect(column(0).every(Boolean)).toBe(true);
    expect(column(grid.width - 1).some(Boolean)).toBe(false);
    expect(inkShare(bits)).toBeGreaterThan(0.35);
    expect(inkShare(bits)).toBeLessThan(0.65);
  });
  it('lightens with brightness and treats transparency as paper', () => {
    const levels = sampleLuminance(ramp(320, 200), grid);
    const darker = inkShare(ditherLevels(levels, grid, { brightness: -60, contrast: 0 }));
    const lighter = inkShare(ditherLevels(levels, grid, { brightness: 60, contrast: 0 }));
    expect(lighter).toBeLessThan(darker);
    const clear = { data: new Uint8ClampedArray(40 * 25 * 4), width: 40, height: 25 };
    expect(
      inkShare(ditherLevels(sampleLuminance(clear, grid), grid, { brightness: 0, contrast: 0 })),
    ).toBe(0);
  });
  it('crops the source to the grid around its centre, like object-fit: cover', () => {
    // A tall image: black top and bottom bands are cropped away, leaving the white middle.
    const width = 40;
    const height = 200;
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    for (let y = 0; y < height; y++)
      if (y < 60 || y >= 140) data.fill(0, y * width * 4, (y + 1) * width * 4);
    for (let i = 3; i < data.length; i += 4) data[i] = 255;
    const bits = ditherLevels(sampleLuminance({ data, width, height }, grid), grid, {
      brightness: 0,
      contrast: 0,
    });
    expect(inkShare(bits)).toBe(0);
  });
  it('paints only the ink and paper colours', () => {
    const pixels = paintBits(Uint8Array.from([1, 0]), new Uint8ClampedArray(8));
    expect(Array.from(pixels)).toEqual([...INK, 255, ...PAPER, 255]);
  });
  it('rejects pixel buffers smaller than their dimensions', () => {
    expect(() => sampleLuminance({ data: [0, 0, 0], width: 2, height: 2 }, grid)).toThrow();
  });
});

describe('dither cache', () => {
  it('never evicts a cover that is still mounted, even past the cap', () => {
    const cache = createDitherCache<number>(24);
    const releases = Array.from({ length: 25 }, (_, index) => {
      const release = cache.retain(`card|${index}`);
      cache.remember(`card|${index}`, index);
      return release;
    });
    expect(cache.get('card|0')).toBe(0);
    expect(cache.has('card|24')).toBe(true);
    // Once covers unmount, the oldest unused keys go first and the cap holds again.
    releases[0]();
    expect(cache.has('card|0')).toBe(false);
    expect(cache.has('card|1')).toBe(true);
  });

  it('evicts the oldest unused key, and replacing a key evicts nothing', () => {
    const cache = createDitherCache<number>(2);
    cache.remember('a', 1);
    cache.remember('b', 2);
    cache.remember('b', 3);
    expect(cache.has('a')).toBe(true);
    const release = cache.retain('a');
    cache.remember('c', 4);
    expect(cache.has('a')).toBe(true);
    expect(cache.has('b')).toBe(false);
    release();
    expect(cache.has('a')).toBe(true);
  });
});
