// Checks that exported covers render as saved (legacy covers as their scene) and keep originals private.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { researchSchema } from '../../src/lib/content-schema';
// Parsing applies the same legacy-cover normalisation the site uses when it reads content.
const records = fs
  .readdirSync('src/content/research')
  .filter((f) => f.endsWith('.json'))
  .map((f) =>
    researchSchema.parse(JSON.parse(fs.readFileSync(`src/content/research/${f}`, 'utf8'))),
  );
test('static artwork and image exports retain visible covers and exclude originals and drafts', async ({
  page,
  request,
  browser,
}) => {
  await page.goto('/research/');
  for (const record of records.filter((r) => r.status !== 'draft')) {
    const art = page.locator(`.card-link[href="/research/${record.slug}/"] .research-art`);
    const cover = record.cover;
    // Card art loads lazily, so bring each card into view before checking loaded pixels.
    await art.scrollIntoViewIfNeeded();
    if (cover?.type === 'scene') {
      await expect(art).toHaveAttribute('data-cover-scene', cover.scene);
      const bitmap = art.locator('img');
      await expect(bitmap).toHaveAttribute(
        'src',
        `/images/working-papers/scenes/${cover.scene}.png`,
      );
      // The bitmap is drawn at exactly 2x in cards, so its dots stay even.
      await expect
        .poll(() => bitmap.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.clientWidth]))
        .toEqual([180, 360]);
      await expect(bitmap).toHaveCSS('image-rendering', 'pixelated');
    }
    if (cover?.type === 'image') {
      await expect(art).toHaveAttribute('data-dither', cover.dither?.enabled ? 'on' : 'off');
      if (cover.dither?.enabled)
        await expect(art.locator('canvas.cover-dither')).toHaveAttribute('data-ready', '');
      if (cover.imageId) {
        const url = `/images/covers/${cover.imageId}.webp`;
        await expect(art.locator('img')).toHaveAttribute('src', url);
        const response = await request.get(url);
        expect(response.status()).toBe(200);
        expect(response.headers()['content-type']).toContain('image/webp');
        expect((await request.get(`/images/covers/${cover.imageId}.original.webp`)).status()).toBe(
          404,
        );
        expect((await request.get(`/admin/api/images/${cover.imageId}/`)).status()).toBe(404);
      }
    }
    if (!cover) await expect(art.locator('.art-empty')).toHaveText('No cover image');
  }
  for (const record of records.filter((r) => r.status === 'draft'))
    if (record.cover?.type === 'image' && record.cover.imageId)
      expect((await request.get(`/images/covers/${record.cover.imageId}.webp`)).status()).toBe(404);
  // Without JavaScript a dithered image falls back to the plain image in the same box.
  const context = await browser.newContext({ javaScriptEnabled: false });
  const reading = await context.newPage();
  await reading.goto(new URL('/research/', page.url()).href);
  for (const record of records.filter((r) => r.status !== 'draft' && r.cover?.type === 'image')) {
    const art = reading.locator(`.card-link[href="/research/${record.slug}/"] .research-art`);
    await expect(art.locator('img.cover-image')).toBeVisible();
    await expect(art.locator('canvas.cover-dither')).toBeHidden();
  }
  await context.close();
  await expect(page.getByRole('link', { name: 'Steve Schoger' })).toHaveCount(0);
});
