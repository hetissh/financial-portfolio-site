// Checks scene selection, new-note suggestions, image crops, the dither controls and saved previews.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import sharp from 'sharp';

test('scene picker, no cover, save and reset', async ({ page }) => {
  await page.goto('/admin/research/note-02/');
  const preview = page.locator('aside .research-art');
  const scenes = page.getByRole('button', { name: 'One-bit scenes', exact: true });
  await scenes.click();
  await expect(scenes).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /Choose .* scene/ })).toHaveCount(9);
  // Choose a different scene even if another browser project saved this fixture.
  const useCoins = (await preview.getAttribute('data-cover-scene')) === 'books';
  const scene = useCoins ? 'coins' : 'books';
  const sceneButton = page.getByRole('button', {
    name: useCoins ? 'Choose Coins scene' : 'Choose Books scene',
    exact: true,
  });
  await sceneButton.click();
  await expect(sceneButton).toHaveAttribute('aria-pressed', 'true');
  await expect(preview).toHaveAttribute('data-cover-scene', scene);
  // Scenes are pixel art: the card preview draws the 180x112 bitmap at a whole-number scale.
  const width = await preview.locator('img').evaluate((el: HTMLImageElement) => el.clientWidth);
  expect([180, 360]).toContain(width);
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved to');
  await page.reload();
  await expect(preview).toHaveAttribute('data-cover-scene', scene);
  await page.getByRole('button', { name: 'Remove cover', exact: true }).click();
  await expect(preview).toHaveClass(/art-fallback/);
  await expect(preview.locator('.art-number')).toBeVisible();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Reset edits', exact: true }).click();
  await expect(preview).toHaveAttribute('data-cover-scene', scene);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
  }
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.goto('/research/');
  await expect(
    page.locator('.card-link[href="/research/the-assumptions-underneath/"] .research-art'),
  ).toHaveAttribute('data-cover-scene', scene);
  // Scenes appear on cards only; the note band keeps the shared banner.
  await page.goto('/research/the-assumptions-underneath/');
  await expect(page.locator('.article-cover .research-art')).toHaveClass(/art-banner/);
});

test('new notes start with the scene suggested by their category', async ({ page }) => {
  await page.goto('/admin/research/new/');
  const preview = page.locator('#artwork-customize .research-art');
  await expect(preview).toHaveAttribute('data-cover-type', 'scene');
  await page.getByLabel('Category', { exact: true }).fill('Banking');
  await expect(preview).toHaveAttribute('data-cover-scene', 'bank');
  await expect(page.getByRole('button', { name: 'Choose Bank scene', exact: true })).toContainText(
    'Suggested for Banking',
  );
  await page.getByRole('button', { name: 'Choose Coins scene', exact: true }).click();
  await page.getByLabel('Category', { exact: true }).fill('Valuation');
  await expect(preview).toHaveAttribute('data-cover-scene', 'coins');
});

test('import, crop, dither, re-crop, cancel, failure recovery and persist images', async ({
  page,
  request,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/admin/research/note-03/');
  const preview = page.locator('aside .research-art');
  await page.getByRole('button', { name: 'One-bit scenes', exact: true }).click();
  await page.getByRole('button', { name: 'Choose Balance scene', exact: true }).click();
  await page.getByRole('button', { name: 'Upload image', exact: true }).click();
  const bytes = await sharp({
    create: { width: 1000, height: 800, channels: 3, background: '#468a79' },
  })
    .png()
    .toBuffer();
  await page
    .getByLabel('Import cover image')
    .setInputFiles({ name: 'Photo.png', mimeType: 'image/png', buffer: bytes });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('img')).toHaveJSProperty('naturalWidth', 1000);
  await dialog.getByLabel('Crop zoom').fill('2');
  const frame = await dialog.locator('img').locator('..').boundingBox();
  await page.mouse.move(frame!.x + frame!.width / 2, frame!.y + frame!.height / 2);
  await page.mouse.down();
  await page.mouse.move(frame!.x + frame!.width / 2 + 20, frame!.y + frame!.height / 2 + 10);
  await page.mouse.up();
  expect(Number(await dialog.getByLabel('Crop horizontal position').inputValue())).toBeLessThan(
    0.5,
  );
  await dialog.getByLabel('Crop horizontal position').fill('0.2');
  await dialog.getByLabel('Crop vertical position').fill('0.7');
  // Keyboard controls and focus stay within the modal.
  await dialog.getByLabel('Crop zoom').focus();
  await page.keyboard.press('ArrowRight');
  expect(Number(await dialog.getByLabel('Crop zoom').inputValue())).toBeGreaterThan(2);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({ path: info.outputPath('artwork-crop.png') });
  await dialog.getByRole('button', { name: 'Use this crop', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(preview).toHaveAttribute('data-cover-type', 'image');
  await expect(preview).toHaveAttribute('data-dither', 'off');
  await expect(preview.locator('img')).toHaveJSProperty('naturalWidth', 497);
  const firstId = await preview.getAttribute('data-cover-image');
  // The dither is off for a new image; turning it on paints the canvas over the image.
  const brightness = page.getByLabel('Brightness', { exact: true });
  await expect(brightness).toBeDisabled();
  await page.getByLabel('Show this image in ink and paper').check();
  await expect(preview).toHaveAttribute('data-dither', 'on');
  await expect(preview.locator('canvas.cover-dither')).toHaveAttribute('data-ready', '');
  await brightness.fill('25');
  await page.getByLabel('Contrast', { exact: true }).fill('-40');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved to');
  await page.reload();
  await expect(preview).toHaveAttribute('data-cover-image', firstId!);
  await expect(preview).toHaveAttribute('data-dither', 'on');
  await expect(brightness).toHaveValue('25');
  await expect(page.getByLabel('Contrast', { exact: true })).toHaveValue('-40');
  await page.getByRole('button', { name: 'Reset levels', exact: true }).click();
  await expect(brightness).toHaveValue('0');
  await page.getByLabel('Show this image in ink and paper').uncheck();
  await expect(preview).toHaveAttribute('data-dither', 'off');
  await page.getByRole('button', { name: 'Adjust image crop', exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Crop zoom')).toHaveValue('2.01');
  await dialog.getByRole('button', { name: 'Reset crop', exact: true }).click();
  await expect(dialog.getByLabel('Crop zoom')).toHaveValue('1');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(preview).toHaveAttribute('data-cover-image', firstId!);
  await page.getByRole('button', { name: 'Adjust image crop', exact: true }).click();
  await page.route('**/admin/api/images/', (route) => route.abort());
  await dialog.getByRole('button', { name: 'Use this crop', exact: true }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeEnabled();
  await page.unroute('**/admin/api/images/');
  await dialog.getByRole('button', { name: 'Use this crop', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  const newId = await preview.getAttribute('data-cover-image');
  expect(newId).not.toBe(firstId);
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved to');
  const editURL = page.url();
  await page.getByRole('link', { name: 'Preview', exact: true }).click();
  await expect(page).toHaveURL(/\/preview\/$/);
  await expect(page.locator('.article-cover .research-art')).toHaveAttribute(
    'data-cover-image',
    newId!,
  );
  await expect(page.locator('.article-page .cover-image')).toHaveJSProperty('naturalWidth', 497);
  await page.goto(editURL);
  await page.getByRole('button', { name: 'Upload image', exact: true }).click();
  await page.getByLabel('Import cover image').setInputFiles({
    name: 'Unsafe.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg/>'),
  });
  await expect(page.locator('main [role=alert]')).toContainText('JPEG, PNG or WebP');
  const hostile = await request.post('/admin/api/images/', {
    headers: { Origin: 'https://attacker.test' },
    multipart: {
      file: { name: 'Photo.png', mimeType: 'image/png', buffer: bytes },
      crop: JSON.stringify({ x: 0.5, y: 0.5, zoom: 1 }),
    },
  });
  expect(hostile.status()).toBe(403);
  expect(
    (
      await request.get(`/admin/api/images/${newId}/`, {
        headers: { 'Sec-Fetch-Site': 'cross-site' },
      })
    ).status(),
  ).toBe(403);
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
  }
  await page.screenshot({ path: info.outputPath('artwork-image.png') });
  expect(errors).toEqual([]);
});
