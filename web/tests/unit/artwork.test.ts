// Checks the scene catalogue, cover contract, legacy normalisation, cover rendering and image storage.
import { describe, it, expect, afterEach } from 'vitest';
import { existsSync, mkdtempSync, rmSync, symlinkSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import {
  SCENE_HEIGHT,
  SCENE_WIDTH,
  sceneArtwork,
  sceneBanner,
  sceneImage,
  stableNoteNumber,
  suggestedScene,
} from '../../src/lib/artwork';
import {
  coverSchema,
  type Cover,
  legacyCoverIds,
  researchSchema,
  suggestLegacyCovers,
} from '../../src/lib/content-schema';
import { draftSuggestedScene, draftToResearch, researchToDraft } from '../../src/lib/admin/form';
import { ResearchArt } from '../../src/components/ResearchArt';
import { cropRectangle, centeredCrop } from '../../src/lib/image-crop';
import { storeCoverImage, imageExists, readCoverImage } from '../../src/lib/admin/images';
import { createResearch, numberLegacyCovers } from '../../src/lib/admin/store';
let roots: string[] = [];
const temporary = () => {
  const p = mkdtempSync(path.join(tmpdir(), 'portfolio-image-'));
  roots.push(p);
  return p;
};
afterEach(() => {
  for (const p of roots) rmSync(p, { recursive: true, force: true });
  roots = [];
});
const base = () => JSON.parse(readFileSync('tests/fixtures/research-note.json', 'utf8'));
const unsplash = {
  imageUrl: 'https://images.unsplash.com/photo-1?w=1080',
  photoUrl: 'https://unsplash.com/photos/1',
  photographer: 'A Photographer',
  photographerUrl: 'https://unsplash.com/@someone',
};
describe('one-bit scene catalogue', () => {
  it('lists the nine design scenes in order, each a crisp 180x112 two-colour bitmap', async () => {
    expect(sceneArtwork.map((scene) => scene.id)).toEqual([
      'balance',
      'hourglass',
      'polyhedron',
      'coins',
      'dividers',
      'steps',
      'books',
      'magic-square',
      'bank',
    ]);
    for (const scene of sceneArtwork) {
      const file = path.join('public', sceneImage(scene.id));
      const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height]).toEqual([SCENE_WIDTH, SCENE_HEIGHT]);
      const colours = new Set<string>();
      for (let i = 0; i < data.length; i += info.channels)
        colours.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
      expect([...colours].sort()).toEqual(['15,23,48', '247,248,251']);
    }
  });
  it('suggests a scene by category keyword, else rotates by note number', () => {
    expect(suggestedScene('Banking', 1).id).toBe('bank');
    expect(suggestedScene('Capital allocation', 1).id).toBe('magic-square');
    expect(suggestedScene('Sector notes', 1).id).toBe('books');
    expect(suggestedScene('Personal finance', 1).id).toBe('steps');
    expect(suggestedScene('Corporate finance', 1).id).toBe('coins');
    expect(suggestedScene('Valuation', 1).id).toBe('polyhedron');
    expect(suggestedScene('Accounting', 1).id).toBe('hourglass');
    expect(suggestedScene('Equity research', 5).id).toBe('balance');
    expect(suggestedScene('Showcase', 1).id).toBe('balance');
    expect(suggestedScene('Showcase', 9).id).toBe('bank');
    expect(suggestedScene('', 10).id).toBe('balance');
    expect(suggestedScene('', Number.NaN).id).toBe('balance');
  });
  it('matches keywords as words, not inside other words', () => {
    // Rotation by note number 4 gives coins, so any other scene would be a false keyword.
    expect(suggestedScene('Chemicals', 4).id).toBe('coins');
    expect(suggestedScene('Calendar effects', 4).id).toBe('coins');
    expect(suggestedScene('Premium brands', 4).id).toBe('coins');
    expect(suggestedScene('Livestock', 4).id).toBe('coins');
    expect(suggestedScene('Home loans and EMIs', 4).id).toBe('steps');
    expect(suggestedScene('Lending', 4).id).toBe('bank');
    expect(suggestedScene('Stock picks', 4).id).toBe('balance');
    for (const category of ['Semiconductors', 'Academic research', 'Insurance premiums'])
      expect(suggestedScene(category, 4).id).toBe('coins');
  });
  it('suggests a draft scene from the typed Note number when set, else the automatic one', () => {
    // A note at automatic position 4 with Note number 7: the picker caption and the
    // re-suggested cover must both use 7 (books), not the position (coins).
    expect(draftSuggestedScene({ category: 'Misc', noteNumber: '7' }, 4).id).toBe('books');
    expect(draftSuggestedScene({ category: 'Misc', noteNumber: '' }, 4).id).toBe('coins');
    expect(draftSuggestedScene({ category: 'Misc', noteNumber: '  ' }, 4).id).toBe('coins');
    expect(draftSuggestedScene({ category: 'Banking', noteNumber: '7' }, 4).id).toBe('bank');
    // A new draft's default cover matches the suggestion for its number.
    expect(researchToDraft(undefined, 5).cover).toEqual({
      type: 'scene',
      scene: draftSuggestedScene({ category: '', noteNumber: '' }, 5).id,
    });
  });
});
describe('legacy covers by note number', () => {
  const theme = { type: 'theme', preset: 'forest', word: 'Clarity', color: '#dbe3d5' };
  const note = (id: string, extra: Record<string, unknown> = {}) => {
    const stored = { ...base(), id, slug: id, category: 'Misc', cover: theme, ...extra };
    return { stored, record: researchSchema.parse(stored) };
  };
  it('rotates swapped legacy covers by displayed note number once the order is known', () => {
    const notes = [
      note('note-a'),
      note('note-b'),
      note('note-c', { noteNumber: 7 }),
      note('note-d', { cover: { type: 'scene', scene: 'bank' } }),
    ];
    const ids = legacyCoverIds(notes.map((entry) => entry.stored));
    expect([...ids]).toEqual(['note-a', 'note-b', 'note-c']);
    const numbered = suggestLegacyCovers(
      notes.map((entry) => entry.record),
      ids,
      (record, index) => record.noteNumber ?? index + 1,
    );
    // Adjacent legacy notes no longer share a scene, and a saved scene is kept.
    expect(numbered.map((record) => record.cover)).toEqual([
      { type: 'scene', scene: 'balance' },
      { type: 'scene', scene: 'hourglass' },
      { type: 'scene', scene: 'books' },
      { type: 'scene', scene: 'bank' },
    ]);
    const records = notes.map((entry) => entry.record);
    expect(suggestLegacyCovers(records, new Set(), () => 1)).toBe(records);
  });
  it('numbers admin legacy covers like the editor, skipping drafts and honouring Note number', () => {
    const notes = [
      note('note-a'),
      note('note-draft', { status: 'draft' }),
      note('note-b'),
      note('note-c', { noteNumber: 9 }),
    ];
    const records = notes.map((entry) => entry.record);
    const ids = legacyCoverIds(notes.map((entry) => entry.stored));
    const numbered = numberLegacyCovers(records, ids);
    // Drafts take no public number, so note-b shows 02 and note-c shows its saved 09.
    expect(numbered.map((record) => (record.cover as { scene: string }).scene)).toEqual([
      'balance',
      'hourglass',
      'hourglass',
      'bank',
    ]);
    // The picker's suggestion for each note marks the scene it actually shows.
    for (const [index, record] of numbered.entries())
      expect(draftSuggestedScene(researchToDraft(record, index + 1), [1, 2, 2, 3][index]).id).toBe(
        (record.cover as { scene: string }).scene,
      );
  });
});
describe('cover contract', () => {
  it('accepts scenes and image covers and rejects unknown or incomplete covers', () => {
    for (const scene of sceneArtwork)
      expect(coverSchema.safeParse({ type: 'scene', scene: scene.id }).success).toBe(true);
    expect(coverSchema.safeParse({ type: 'scene', scene: 'forest' }).success).toBe(false);
    expect(coverSchema.safeParse({ type: 'image' }).success).toBe(false);
    expect(coverSchema.safeParse({ type: 'image', imageId: randomUUID() }).success).toBe(false);
    expect(coverSchema.safeParse({ type: 'image', unsplash }).success).toBe(true);
    expect(
      coverSchema.safeParse({
        type: 'image',
        unsplash: { ...unsplash, imageUrl: 'https://attacker.test/x.jpg' },
      }).success,
    ).toBe(false);
  });
  it('validates dither settings and fills missing levels with zero', () => {
    const parse = (dither: unknown) => coverSchema.safeParse({ type: 'image', unsplash, dither });
    expect(parse({ enabled: true }).data).toMatchObject({
      dither: { enabled: true, brightness: 0, contrast: 0 },
    });
    expect(parse({ enabled: false, brightness: -100, contrast: 100 }).success).toBe(true);
    for (const bad of [{}, { enabled: true, brightness: 101 }, { enabled: true, contrast: 2.5 }])
      expect(parse(bad).success).toBe(false);
  });
  it('replaces legacy covers on read with the suggested scene, without failing validation', () => {
    const legacy = [
      { type: 'theme', preset: 'forest', word: 'Clarity', color: '#dbe3d5', variation: 0 },
      { type: 'theme', preset: 'grid', word: 'Grid', color: '#123456' },
      { type: 'hero', hero: 'jigsaw', word: 'Evidence', color: '#dce3e6' },
      { word: 'Growth', color: '#123456', variation: 2 },
      { type: 'generated', word: 'Growth', color: '#123456', seed: randomUUID() },
    ];
    for (const cover of legacy) {
      expect(researchSchema.parse({ ...base(), category: 'Banking', cover }).cover).toEqual({
        type: 'scene',
        scene: 'bank',
      });
      expect(
        researchSchema.parse({ ...base(), category: 'Misc', noteNumber: 3, cover }).cover,
      ).toEqual({ type: 'scene', scene: 'polyhedron' });
      // Without a saved number the rotation is stable for the note's id.
      const first = researchSchema.parse({ ...base(), category: 'Misc', cover }).cover;
      expect(researchSchema.parse({ ...base(), category: 'Misc', cover }).cover).toEqual(first);
      expect(first).toEqual({
        type: 'scene',
        scene: sceneArtwork[stableNoteNumber(base().id) - 1].id,
      });
    }
    expect(researchSchema.safeParse({ ...base(), cover: { type: 'video' } }).success).toBe(false);
    expect(researchSchema.parse(base()).cover).toBeUndefined();
  });
  it('keeps older image covers working with the dither off', () => {
    const cover = { type: 'image', unsplash, word: 'Image', color: '#f2eee3', variation: 0 };
    const parsed = researchSchema.parse({ ...base(), cover }).cover;
    expect(parsed).toEqual({ type: 'image', unsplash });
    const html = renderToStaticMarkup(createElement(ResearchArt, { cover: parsed }));
    expect(html).toContain('data-dither="off"');
    expect(html).toContain(`src="${unsplash.imageUrl}"`);
    expect(html).not.toContain('<canvas');
  });
  it('round-trips scene and dithered image covers through the admin draft', () => {
    for (const cover of [
      { type: 'scene', scene: 'books' },
      { type: 'image', unsplash, dither: { enabled: true, brightness: 15, contrast: -20 } },
    ]) {
      const record = researchSchema.parse({ ...base(), cover });
      expect(researchSchema.parse(draftToResearch(researchToDraft(record))).cover).toEqual(cover);
    }
  });
  it('starts new notes with the scene suggested for their number', () => {
    expect(researchToDraft(undefined, 3).cover).toEqual({ type: 'scene', scene: 'polyhedron' });
    expect(researchToDraft(researchSchema.parse(base())).cover).toBeUndefined();
  });
});
describe('cover rendering', () => {
  it('renders a scene as a decorative integer-sized bitmap with no text on the art', () => {
    const html = renderToStaticMarkup(
      createElement(ResearchArt, { cover: { type: 'scene', scene: 'balance' }, number: '07' }),
    );
    expect(html).toContain('class="research-art art-scene"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('data-note-number="07"');
    expect(html).toContain('src="/images/working-papers/scenes/balance.png"');
    expect(html).toContain('width="180" height="112" alt=""');
    expect(html).not.toMatch(/FIELD NOTES|No cover image|07<\/span>/);
  });
  it('shows the numbered tile, labelled for public cards, when a note has no cover', () => {
    const html = renderToStaticMarkup(createElement(ResearchArt, { number: '12' }));
    expect(html).toContain('class="research-art art-fallback"');
    expect(html).toContain('<span class="art-number">12</span>');
    expect(html).toContain('<span class="art-empty">No cover image</span>');
  });
  it('paints dithered image covers on a canvas over a plain image fallback', () => {
    const html = renderToStaticMarkup(
      createElement(ResearchArt, {
        cover: { type: 'image', unsplash, dither: { enabled: true, brightness: 0, contrast: 0 } },
      }),
    );
    expect(html).toContain('art-dithered');
    expect(html).toContain('data-dither="on"');
    expect(html).toMatch(
      /<canvas class="cover-dither" width="180" height="112" aria-hidden="true">/,
    );
    // The fallback stays in the server HTML, and is requested with CORS so the canvas can read it.
    expect(html).toMatch(/<img class="cover-image" crossorigin="anonymous" src="[^"]+unsplash/);
    expect(html).not.toContain('data-ready');
  });
  it('opens a note on the same cover its card shows, or the shared banner without one', () => {
    const band = (cover?: Cover) =>
      renderToStaticMarkup(createElement(ResearchArt, { cover, surface: 'band' }));
    expect(band()).toContain('src="/images/working-papers/note-banner.png"');
    for (const { id } of sceneArtwork) {
      const html = band({ type: 'scene', scene: id });
      expect(html).toContain('art-band art-banner');
      expect(html).toContain(`src="/images/working-papers/note-banners/${id}.png"`);
      expect(existsSync(`public${sceneBanner(id)}`), id).toBe(true);
    }
    const image = renderToStaticMarkup(
      createElement(ResearchArt, {
        surface: 'band',
        cover: { type: 'image', unsplash, dither: { enabled: true, brightness: 0, contrast: 0 } },
      }),
    );
    expect(image).toContain('art-image art-band art-dithered');
    expect(image).toContain('width="720" height="180"');
    expect(image).toContain('loading="eager"');
  });
});
describe('image crop and storage', () => {
  it('bounds a 1.55 crop at all positions and zoom levels', () => {
    for (const [w, h] of [
      [1550, 1000],
      [1000, 1550],
      [2000, 700],
    ])
      for (const zoom of [1, 2, 5])
        for (const x of [0, 0.5, 1])
          for (const y of [0, 0.5, 1]) {
            const rect = cropRectangle(w, h, { x, y, zoom });
            expect(rect.left).toBeGreaterThanOrEqual(0);
            expect(rect.top).toBeGreaterThanOrEqual(0);
            expect(rect.left + rect.width).toBeLessThanOrEqual(w);
            expect(rect.top + rect.height).toBeLessThanOrEqual(h);
            expect(Math.abs(rect.width / rect.height - 1.55)).toBeLessThan(0.025);
          }
    expect(() => cropRectangle(100, 100, { x: NaN, y: 0.5, zoom: 1 })).toThrow();
  });
  it('crops the chosen pixels, re-encodes originals, and stores crops privately', async () => {
    const root = temporary();
    const left = await sharp({
      create: { width: 155, height: 100, channels: 3, background: '#ff0000' },
    })
      .png()
      .toBuffer();
    const right = await sharp({
      create: { width: 155, height: 100, channels: 3, background: '#0000ff' },
    })
      .png()
      .toBuffer();
    const bytes = await sharp({
      create: { width: 310, height: 100, channels: 3, background: '#fff' },
    })
      .composite([
        { input: left, left: 0, top: 0 },
        { input: right, left: 155, top: 0 },
      ])
      .png()
      .toBuffer();
    const a = await storeCoverImage(bytes, 'Colour.png', { x: 0, y: 0.5, zoom: 1 }, root);
    const b = await storeCoverImage(bytes, 'Colour.png', { x: 1, y: 0.5, zoom: 1 }, root);
    for (const [id, colour] of [
      [a.id, [255, 0, 0]],
      [b.id, [0, 0, 255]],
    ] as const) {
      expect(imageExists(id, root)).toBe(true);
      const { data, info } = await sharp(readCoverImage(id, false, root))
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect(info.width).toBe(155);
      expect(info.height).toBe(100);
      for (let c = 0; c < 3; c++)
        expect(Math.abs(data[(50 * 155 + 75) * info.channels + c] - colour[c])).toBeLessThan(8);
      expect((await sharp(readCoverImage(id, true, root)).metadata()).format).toBe('webp');
    }
  });
  it('normalises camera orientation and removes source metadata', async () => {
    const root = temporary();
    const bytes = await sharp({
      create: { width: 120, height: 80, channels: 3, background: '#123456' },
    })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const { id } = await storeCoverImage(bytes, 'Camera.jpg', centeredCrop, root);
    const original = await sharp(readCoverImage(id, true, root)).metadata();
    expect(original.width).toBe(80);
    expect(original.height).toBe(120);
    expect(original.orientation).toBeUndefined();
    expect(original.exif).toBeUndefined();
  });
  it('rejects invalid formats, oversized uploads, missing assets and path escapes', async () => {
    const root = temporary();
    await expect(
      storeCoverImage(Buffer.from('<svg/>'), 'Unsafe.svg', centeredCrop, root),
    ).rejects.toThrow();
    await expect(
      storeCoverImage(Buffer.from('not image'), 'Fake.png', centeredCrop, root),
    ).rejects.toThrow();
    await expect(
      storeCoverImage(Buffer.alloc(10 * 1024 * 1024 + 1), 'Huge.png', centeredCrop, root),
    ).rejects.toThrow();
    expect(() =>
      createResearch(
        {
          ...base(),
          slug: 'missing-image',
          attachments: [],
          cover: { type: 'image', imageId: randomUUID(), crop: centeredCrop },
        },
        { root },
      ),
    ).toThrow();
    const bytes = await sharp({
      create: { width: 100, height: 100, channels: 3, background: '#fff' },
    })
      .png()
      .toBuffer();
    const { id } = await storeCoverImage(bytes, 'Photo.png', centeredCrop, root);
    expect(imageExists('../outside', root)).toBe(false);
    const target = path.join(root, 'images', `${id}.webp`);
    rmSync(target);
    const outside = temporary();
    const other = await storeCoverImage(bytes, 'Outside.png', centeredCrop, outside);
    symlinkSync(path.join(outside, 'images', `${other.id}.webp`), target);
    expect(imageExists(id, root)).toBe(false);
  });
});
