// Checks public routes, navigation, accessibility, and static-export boundaries.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

test('pages render without runtime or asset errors and fit narrow screens', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Financial Portfolio');
  // The default A⁽ⁿ⁾ artwork loads in the header, and the tab icon is the same mark's PNG.
  const mark = page.locator('.brand .logo-mark');
  await expect(mark).toBeVisible();
  expect(await mark.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(80);
  const icon = page.locator('link[rel="icon"][type="image/png"]');
  await expect(icon).toHaveAttribute('href', /\/images\/brand\/logo-icon\.png$/);
  const selected = await page.locator('#research-rail > li').count();
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    ).toBeTruthy();
    if (width === 390) {
      const card = await page.locator('#research-rail > li').first().boundingBox();
      expect(card!.width).toBeGreaterThan(width * 0.7);
      await expect(page.getByRole('button', { name: 'Next research' })).toBeEnabled();
    }
    // Up to three selected notes fit one desktop row, so the rail needs no arrows there.
    if (width === 1440 && selected <= 3)
      await expect(page.getByRole('button', { name: 'Next research' })).toHaveCount(0);
  }
  await page.getByRole('link', { name: 'View all research' }).click();
  await expect(page).toHaveURL(/\/research\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ideas worth');
  expect(errors).toEqual([]);
});

test('the home illustration, latest notes and example model render and recalculate', async ({
  page,
}) => {
  await page.goto('/');
  const hero = page.locator('.home-hero');
  await expect(hero.getByRole('link', { name: 'Read the research' })).toHaveAttribute(
    'href',
    '/research/',
  );
  await expect(hero.getByRole('img', { name: /dithered still life/ })).toBeVisible();
  const latest = hero.getByRole('navigation', { name: 'Latest notes' }).getByRole('link');
  expect(await latest.count()).toBeGreaterThan(0);
  expect(await latest.count()).toBeLessThanOrEqual(4);
  await expect(latest.first()).toHaveAttribute('href', /^\/research\/[^/]+\/$/);
  const model = page.getByRole('region', { name: 'Illustrative valuation model' });
  await expect(model).toContainText('Illustrative figures in ₹ crore');
  const total = model.locator('tfoot td');
  const base = Number(await total.innerText());
  await model.getByLabel('Discount rate').selectOption('13');
  await model.getByRole('button', { name: 'Recalculate' }).click();
  await expect(model.getByRole('status')).toContainText('Calculated at 13%');
  await expect(model.locator('code')).toHaveText('=NPV(13%, B2:B6)');
  expect(Number(await total.innerText())).toBeLessThan(base);
});

test('the archive filters and searches notes and supports both reading views', async ({ page }) => {
  await page.goto('/research/');
  const search = page.getByRole('searchbox', { name: 'Search notes' });
  const category = page.getByRole('button', { name: 'Showcase', exact: true });
  await category.click();
  await expect(category).toHaveAttribute('aria-pressed', 'true');
  await search.fill('pictures evidence');
  await expect(page.getByRole('status')).toHaveText('Showing 1 note in Showcase');
  await expect(page.locator('.research-grid .card-link')).toHaveCount(1);
  await page.getByRole('button', { name: 'List', exact: true }).click();
  const row = page.locator('.research-list .archive-row');
  await expect(row).toHaveText(/Evidence in pictures/);
  await expect(row).toHaveAttribute('href', '/research/showcase-images/');
  await search.fill('no result can match this');
  await expect(page.getByRole('heading', { name: 'No matching notes' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(search).toHaveValue('');
  await expect(page.getByRole('button', { name: 'All', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Cards', exact: true }).click();
  await expect(page.locator('.research-grid .card-link').first()).toBeVisible();
});

test('the phone menu and article contents support keyboard navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  const menu = page.locator('.mobile-nav summary');
  await menu.focus();
  await menu.press('Enter');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('link', { name: 'Research', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(nav).toHaveCount(0);
  await page.goto('/research/showcase-formatting/');
  await page.locator('.article-toc-mobile summary').click();
  await page
    .getByRole('navigation', { name: 'On this page' })
    .getByRole('link', { name: 'The question' })
    .click();
  await expect(page).toHaveURL(/#question$/);
  await expect(page.locator('#question-title')).toBeInViewport();
});

test('Back to top works repeatedly and preserves keyboard focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // A narrow viewport keeps the rail scrollable, so its enabled arrow signals hydration.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#top');
  await expect(page.getByRole('button', { name: 'Next research' })).toBeEnabled();
  for (let cycle = 0; cycle < 3; cycle++) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200);
    await page.getByRole('link', { name: 'Back to top' }).click();
    await expect
      .poll(() => page.evaluate(() => scrollY), { timeout: 15000 })
      .toBeLessThanOrEqual(2);
  }
  const back = page.getByRole('link', { name: 'Back to top' });
  await back.focus();
  await back.press('Enter');
  await expect(page.locator('#top')).toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThanOrEqual(2);
});

test('normal-motion Back to top and viewport changes do not leave a trapped scroller', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Back to top' }).click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThanOrEqual(2);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByRole('link', { name: 'Back to top' }).click();
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 15000 }).toBeLessThanOrEqual(2);
});

test('research arrows reach both rail boundaries without moving the document', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/#research');
  const next = page.getByRole('button', { name: 'Next research' });
  const previous = page.getByRole('button', { name: 'Previous research' });
  await expect(previous).toBeDisabled();
  await next.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  const expectSynchronizedControls = async () => {
    await expect
      .poll(() =>
        page.evaluate(() => {
          const rail = document.querySelector('#research-rail')!;
          const previous = document.querySelector<HTMLButtonElement>(
            '[aria-label="Previous research"]',
          )!;
          const next = document.querySelector<HTMLButtonElement>('[aria-label="Next research"]')!;
          return (
            previous.disabled === rail.scrollLeft <= 2 &&
            next.disabled === rail.scrollLeft >= rail.scrollWidth - rail.clientWidth - 2
          );
        }),
      )
      .toBe(true);
  };
  for (
    let attempt = 0;
    attempt < (await page.locator('#research-rail > li').count()) * 2 && (await next.isEnabled());
    attempt++
  ) {
    await next.click();
    await expectSynchronizedControls();
  }
  await expect(next).toBeDisabled();
  expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(3);
  await expect(previous).toBeEnabled();
  for (
    let attempt = 0;
    attempt < (await page.locator('#research-rail > li').count()) * 2 &&
    (await previous.isEnabled());
    attempt++
  ) {
    await previous.click();
    await expectSynchronizedControls();
  }
  await expect(previous).toBeDisabled();
  await expect
    .poll(() => page.locator('#research-rail').evaluate((element) => element.scrollLeft))
    .toBeLessThanOrEqual(2);
});

test('every research detail route loads directly, refreshes, and links to the next note', async ({
  page,
}) => {
  await page.goto('/research/');
  const notes = await page.locator('.research-grid .card-link').evaluateAll((elements) =>
    elements.map((element) => ({
      href: element.getAttribute('href')!,
      sample: element.querySelector('.card-foot')?.textContent?.includes('Example note') ?? false,
    })),
  );
  expect(notes.length).toBeGreaterThanOrEqual(3);
  for (const [index, note] of notes.entries()) {
    const response = await page.goto(note.href);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    if (note.sample) await expect(page.locator('.sample-note')).toBeVisible();
    else await expect(page.locator('.sample-note')).toHaveCount(0);
    await expect(page.locator('.next-note')).toHaveAttribute(
      'href',
      notes[(index + 1) % notes.length].href,
    );
    expect((await page.reload())?.status()).toBe(200);
  }
  await page.locator('.next-note').click();
  await expect(page).toHaveURL(new URL(notes[0].href, page.url()).href);
});

test('unknown routes return real 404s with working navigation', async ({ page }) => {
  const response = await page.goto('/research/does-not-exist/');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('off the page');
  await page.getByRole('link', { name: 'Browse the research' }).click();
  await expect(page).toHaveURL(/\/research\/$/);
});

test('the local admin is not part of the static export', async ({ page }) => {
  for (const route of ['/admin/', '/admin/research/new/', '/admin/api/profile/'])
    expect((await page.goto(route))?.status()).toBe(404);
});

test('core reading and anchors work without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    reducedMotion: 'reduce',
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto(`${baseURL}/`);
  await page.getByRole('link', { name: 'Read the research' }).click();
  await expect(page).toHaveURL(/\/research\/$/);
  await page.getByRole('link', { name: 'Back to top' }).click();
  await expect(page).toHaveURL(/#top$/);
  await expect(page.locator('#top')).toBeInViewport();
  await page.locator('.card-link').first().click();
  await expect(page.locator('.article-body')).toBeVisible();
  await context.close();
});

test('keyboard focus can reach an off-screen research card', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#research');
  await expect(page.getByRole('button', { name: 'Next research' })).toBeEnabled();
  const cards = page.locator('#research-rail .card-link');
  await cards.first().focus();
  // WebKit on macOS uses Option+Tab to include links in keyboard navigation.
  const key = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
  for (let index = 1; index < (await cards.count()); index++) await page.keyboard.press(key);
  await expect(cards.last()).toBeFocused();
  const visible = await cards.last().evaluate((element) => {
    const box = element.getBoundingClientRect();
    const rail = document.querySelector('#research-rail')!.getBoundingClientRect();
    return box.left >= rail.left - 2 && box.right <= rail.right + 2;
  });
  expect(visible).toBeTruthy();
});

test('automated accessibility checks pass on home, index, and detail', async ({ page }) => {
  for (const route of ['/', '/research/', '/research/showcase-images/']) {
    await page.goto(route);
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(result.violations).toEqual([]);
  }
});

test('native touch scrolling works over the research rail', async ({
  page,
  context,
  browserName,
  isMobile,
}) => {
  test.skip(
    browserName !== 'chromium' || !isMobile,
    'Uses Chromium mobile touch dispatch; real device testing remains separate.',
  );
  await page.goto('/#research');
  await expect(page.getByRole('button', { name: 'Next research' })).toBeEnabled();
  const session = await context.newCDPSession(page);
  const box = await page.locator('#research-rail').boundingBox();
  if (!box) throw new Error('Missing rail');
  const x = box.x + 120;
  const y = Math.min(box.y + 160, 450);
  const startY = await page.evaluate(() => scrollY);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let step = 1; step <= 6; step++) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: y - step * 25 }],
    });
    await page.waitForTimeout(30);
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(startY + 30);
  await page.goto('/#research');
  await expect(page.getByRole('button', { name: 'Next research' })).toBeEnabled();
  const rail = await page.locator('#research-rail').boundingBox();
  if (!rail) throw new Error('Missing rail');
  const touchY = Math.max(60, rail.y + 80);
  expect(touchY).toBeLessThan(rail.y + rail.height);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 360, y: touchY }],
  });
  for (let step = 1; step <= 6; step++) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 360 - step * 45, y: touchY }],
    });
    await page.waitForTimeout(30);
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect
    .poll(() => page.locator('#research-rail').evaluate((element) => element.scrollLeft))
    .toBeGreaterThan(30);
});

test('research navigation and browser history preserve usable page scrolling', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#about')).toHaveCount(0);
  await page.goto('/#research');
  await page.getByRole('link', { name: 'View all research' }).click();
  await expect(page).toHaveURL(/\/research\/$/);
  await page.goBack();
  await expect(page).toHaveURL(/#research$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/research\/$/);
  await page.getByRole('link', { name: 'Back to top' }).click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThanOrEqual(2);
});

test('static export excludes private workbook content and admin endpoints', async ({
  page,
  request,
}) => {
  await page.goto('/research/');
  await expect(page.getByRole('link', { name: 'Download Excel', exact: true })).toHaveCount(0);
  expect((await request.get('/downloads/workbooks/')).status()).toBe(404);
  expect((await request.get('/src/content/workbooks/')).status()).toBe(404);
  expect((await request.get('/admin/api/workbooks/')).status()).toBe(404);
  await expect(
    page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Admin' }),
  ).toHaveCount(0);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
});

test('showcase card artwork matches the home, index, article and no-JavaScript export', async ({
  page,
  browser,
}) => {
  const note = JSON.parse(readFileSync('src/content/research/showcase-images.json', 'utf8'));
  for (const route of ['/', '/research/', `/research/${note.slug}/`]) {
    await page.goto(route);
    const art = route.includes(note.slug)
      ? page.locator('.article-cover .research-art')
      : page.locator(`.card-link[href="/research/${note.slug}/"] .research-art`);
    if (note.cover) {
      await expect(art).toHaveAttribute('data-cover-word', note.cover.word);
      await expect(art).toHaveAttribute('data-cover-color', note.cover.color.toLowerCase());
      await expect(art).toHaveAttribute('data-cover-variation', String(note.cover.variation ?? 0));
      if (note.cover.seed) await expect(art).toHaveAttribute('data-cover-seed', note.cover.seed);
    } else {
      await expect(art).toHaveClass(new RegExp(`art-${note.theme}`));
    }
    await expect(
      art.locator(
        note.cover?.type === 'image'
          ? 'img'
          : note.cover?.type === 'hero'
            ? '.hero-pattern-layer'
            : 'svg',
      ),
    ).toBeVisible();
  }
  const context = await browser.newContext({ javaScriptEnabled: false });
  const reading = await context.newPage();
  await reading.goto(new URL(`/research/${note.slug}/`, page.url()).href);
  const art = reading.locator('.article-cover .research-art');
  if (note.cover) await expect(art).toHaveAttribute('data-cover-word', note.cover.word);
  await expect(
    art.locator(
      note.cover?.type === 'image'
        ? 'img'
        : note.cover?.type === 'hero'
          ? '.hero-pattern-layer'
          : 'svg',
    ),
  ).toBeVisible();
  await context.close();
});
