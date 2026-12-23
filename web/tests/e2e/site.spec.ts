// Checks public routes, navigation, accessibility, and static-export boundaries.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { researchSchema } from '../../src/lib/content-schema';

test('shared links preview the saved title, role and current hero art', async ({
  page,
  request,
}) => {
  await page.goto('/');
  const role = await page.locator('.home-hero .data-label').textContent();
  const property = (name: string) => page.locator(`meta[property="${name}"]`);
  await expect(property('og:title')).toHaveAttribute('content', `Financial Portfolio — ${role}`);
  await expect(property('og:image')).toHaveAttribute('content', /\/share-card\.png$/);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
    'content',
    /\/share-card\.png$/,
  );
  expect((await request.get('/share-card.png')).status()).toBe(200);
});

test('pages render without runtime or asset errors and fit narrow screens', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Financial Portfolio');
  // The capsule draws the default A⁽ⁿ⁾ badge inline at 30 px; the tab icon is its PNG render.
  const mark = page.locator('.capsule-brand .brand-badge[data-logo="mark"]');
  await expect(mark).toBeVisible();
  const markBox = await mark.boundingBox();
  expect(Math.round(markBox!.width)).toBe(30);
  expect(Math.round(markBox!.height)).toBe(30);
  const icon = page.locator('link[rel="icon"][type="image/png"]');
  await expect(icon).toHaveAttribute('href', /\/images\/brand\/logo-badge\.png$/);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    ).toBeTruthy();
    // The full-bleed contact band must not push content past the viewport either.
    expect(
      await page
        .locator('#contact')
        .evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
    ).toBeTruthy();
  }
  await page.getByRole('link', { name: 'View all research' }).click();
  await expect(page).toHaveURL(/\/research\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ideas worth');
  expect(errors).toEqual([]);
});

test('the home stage and example model render, and the slider recalculates every sheet', async ({
  page,
}) => {
  await page.goto('/');
  const hero = page.locator('.home-hero');
  await expect(hero.getByRole('link', { name: 'Read the research' })).toHaveAttribute(
    'href',
    '/research/',
  );
  await expect(hero.getByRole('img', { name: /School of Athens/ })).toBeAttached();
  // The same picture covers the window at every size and stays put; only its frames change.
  const art = hero.locator('.home-hero-art');
  const original = page.viewportSize()!;
  for (const size of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
    { width: 2560, height: 1300 },
  ]) {
    await page.setViewportSize(size);
    await expect(art).toHaveCSS('background-image', /school-of-athens-full\.png/);
    await expect(art).toHaveCSS('animation-name', /hero-frames/);
    const box = (await hero.boundingBox())!;
    const picture = (await art.boundingBox())!;
    expect(picture.x).toBeLessThanOrEqual(1);
    expect(picture.x + picture.width).toBeGreaterThanOrEqual(size.width - 1);
    expect(picture.y).toBeLessThanOrEqual(box.y + 1);
    expect(picture.y + picture.height).toBeGreaterThanOrEqual(box.y + box.height - 1);
    expect(Math.round(box.width)).toBe(size.width);
    expect(Math.abs(box.y + box.height - size.height)).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize(original);
  // The still life sits in Credentials, which only renders with a visible résumé or certificate.
  const credentials = page.locator('#credentials');
  if (await credentials.count())
    await expect(credentials.getByRole('img', { name: /dithered still life/ })).toBeVisible();
  const model = page.getByRole('region', { name: 'Example valuation model' });
  await expect(model.locator('code')).toHaveText('=NPV(12%, B2:B6)');
  const total = model.locator('tfoot td').last();
  await expect(total).toHaveText('429.1');
  await model.getByRole('tab', { name: 'Sensitivity' }).click();
  await expect(model.getByRole('tabpanel')).toContainText('417.7');
  // Arrow keys move between sheets, and the slider reaches all of them.
  await model.getByRole('tab', { name: 'Sensitivity' }).press('ArrowLeft');
  await expect(model.getByRole('tab', { name: 'Inputs' })).toHaveAttribute('aria-selected', 'true');
  await model.getByRole('slider', { name: 'Discount rate' }).fill('13');
  await expect(model.getByRole('tabpanel')).toContainText('13%');
  await expect(model.getByRole('status')).toContainText('Calculated at 13%');
  await model.getByRole('tab', { name: 'DCF' }).click();
  await expect(model.locator('code')).toHaveText('=NPV(13%, B2:B6)');
  await expect(total).toHaveText('417.7');
  await model.getByRole('button', { name: 'Recalculate' }).click();
  await expect(model.locator('.model-status')).toHaveText('Calculated');
});

test('the home title spreads and fades as the stage scrolls away while the picture stays put', async ({
  page,
}) => {
  await page.goto('/');
  const title = page.getByRole('heading', { level: 1 });
  const read = () =>
    page.evaluate(() => {
      const stage = document.querySelector('.home-hero')!.getBoundingClientRect();
      const art = document.querySelector('.home-hero-art')!.getBoundingClientRect();
      return {
        spacing: parseFloat(
          getComputedStyle(document.querySelector('.home-hero h1')!).letterSpacing,
        ),
        opacity: Number(getComputedStyle(document.querySelector('.home-hero-copy')!).opacity),
        art: Math.round(art.top - stage.top),
      };
    });
  const rest = await read();
  expect(rest.opacity).toBe(1);
  await page.evaluate(() => window.scrollTo({ top: 350, behavior: 'instant' }));
  await expect.poll(async () => (await read()).spacing).toBeGreaterThan(rest.spacing);
  const away = await read();
  expect(away.opacity).toBeLessThan(1);
  expect(away.art).toBe(rest.art);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(async () => (await read()).spacing).toBe(rest.spacing);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await page.evaluate(() => window.scrollTo({ top: 350, behavior: 'instant' }));
  await expect(page.locator('.ticket-picker')).toHaveAttribute('data-ready', '');
  expect((await read()).spacing).toBe(rest.spacing);
  await expect(title).toHaveText('Financial Portfolio');
});

test('Pause motion stops looping art and is remembered', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Pause motion' }).click();
  await expect(page.locator('.live-dot')).toHaveCSS('animation-play-state', /paused/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play motion' })).toBeVisible();
  await expect(page.locator('.live-dot')).toHaveCSS('animation-play-state', /paused/);
  await page.getByRole('button', { name: 'Play motion' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-motion', 'paused');
});

test('the note wall loops by itself, by dragging and by sideways scrolling without opening a note', async ({
  page,
  isMobile,
}) => {
  await page.goto('/research/');
  const card = page.locator('.wall-card').first();
  const angle = () =>
    card.evaluate((node) => parseFloat(getComputedStyle(node).getPropertyValue('--angle')));
  const start = await angle();
  await expect.poll(angle).not.toBe(start);
  await page.getByRole('button', { name: 'Pause motion' }).click();
  await page.waitForTimeout(200);
  const paused = await angle();
  await page.waitForTimeout(300);
  expect(await angle()).toBe(paused);
  if (isMobile) return;
  const box = (await page.locator('.wall-view').boundingBox())!;
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await page.mouse.move(middle.x - 160, middle.y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(angle).not.toBe(paused);
  await expect(page).toHaveURL(/\/research\/$/);
  // Far more scrolling than one lap: cards still cover the view, so there is no end to reach.
  for (let turn = 0; turn < 12; turn++) await page.mouse.wheel(400, 0);
  const inView = await page.locator('.wall-card').evaluateAll(
    (cards) =>
      cards.filter((node) => {
        const place = node.getBoundingClientRect();
        return (
          getComputedStyle(node).visibility === 'visible' &&
          place.right > 0 &&
          place.left < innerWidth
        );
      }).length,
  );
  expect(inView).toBeGreaterThanOrEqual(5);
});

test('the archive filters and searches notes and supports both reading views', async ({
  page,
  isMobile,
}) => {
  await page.goto('/research/');
  const search = page.getByRole('searchbox', { name: 'Search notes' });
  const category = page.getByRole('button', { name: 'Showcase', exact: true });
  await category.click();
  await expect(category).toHaveAttribute('aria-pressed', 'true');
  await search.fill('pictures evidence');
  await expect(page.locator('.archive-count')).toHaveText(
    'Showing 1 note in Showcase for “pictures evidence”',
  );
  await expect(page.locator('.research-grid .card-link')).toHaveCount(1);
  const listButton = page.getByRole('button', { name: 'List', exact: true });
  // The phone board has no Cards/List toggle; phones always read the cards.
  if (isMobile) {
    await expect(listButton).toBeHidden();
  } else {
    await listButton.click();
    await expect(listButton).toHaveAttribute('aria-pressed', 'true');
    const row = page.locator('.research-list .archive-row');
    await expect(row).toHaveText(/Evidence in pictures/);
    await expect(row).toHaveAttribute('href', '/research/showcase-images/');
  }
  await search.fill('no result can match this');
  await expect(page.getByRole('heading', { name: 'No notes match that search' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear search and filters' }).click();
  await expect(search).toHaveValue('');
  await expect(page.getByRole('button', { name: 'All', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  if (!isMobile) await page.getByRole('button', { name: 'Cards', exact: true }).click();
  await expect(page.locator('.research-grid .card-link').first()).toBeVisible();
});

test('the phone capsule and article contents support keyboard navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('link', { name: 'Research', exact: true })).toBeVisible();
  // Phones leave the in-page links out, as on the board.
  await expect(nav.getByRole('link', { name: 'Contact' })).toHaveCount(0);
  await page.goto('/research/showcase-formatting/');
  await page.locator('.article-toc-mobile summary').click();
  await page
    .getByRole('navigation', { name: 'On this page' })
    .getByRole('link', { name: 'Words and emphasis' })
    .click();
  await expect(page).toHaveURL(/#section-1$/);
  await expect(page.locator('#section-1 h2')).toBeInViewport();
});

test('note contents follow the section being read and the next-note card lays out as a row', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones show the contents disclosure without a highlight.');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/research/showcase-formatting/');
  const current = page.locator('.article-toc [aria-current="location"]');
  await expect(current).toHaveText('Words and emphasis');
  const links = page.locator('.article-toc').getByRole('link');
  const second = links.nth(1);
  await second.click();
  await expect(current).toHaveText((await second.textContent()) ?? '');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(current).toHaveText((await links.last().textContent()) ?? '');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(current).toHaveText('Words and emphasis');
  await expect(page.locator('.next-note')).toHaveCSS('display', 'flex');
});

test('the navy contact band and footer stay legible and the sprite respects reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.site-footer')).toHaveCSS('background-color', 'rgb(15, 23, 48)');
  await expect(page.locator('.contact-shell')).toHaveCSS('background-color', 'rgb(15, 23, 48)');
  const armillary = page.locator('.contact-armillary');
  await armillary.scrollIntoViewIfNeeded();
  await expect(armillary).toHaveCSS('animation-name', 'none');
  // Focus on the navy band uses a white ring; the ink one would be invisible there.
  const back = page.getByRole('link', { name: 'Back to top' });
  await back.focus();
  await expect(back).toHaveCSS('outline-color', 'rgb(255, 255, 255)');
  const result = await new AxeBuilder({ page })
    .include('.contact-shell')
    .include('.site-footer')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(result.violations).toEqual([]);
});

test('Back to top works repeatedly and preserves keyboard focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#top');
  // The tickets mark themselves once hydrated, which is when Back to top is interactive too.
  await expect(page.locator('.ticket-picker')).toHaveAttribute('data-ready', '');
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
    // Notes sit inside the Research section, so its nav link is current but not the page.
    if (index === 0)
      await expect(
        page
          .getByRole('navigation', { name: 'Main navigation' })
          .getByRole('link', { name: 'Research', exact: true }),
      ).toHaveAttribute('aria-current', 'true');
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

test('automated accessibility checks pass on home, index, detail and the missing page', async ({
  page,
}) => {
  // Contrast is measured on settled text, not on the fade-in.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const route of ['/', '/research/', '/research/showcase-images/', '/nope/']) {
    await page.goto(route);
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(result.violations).toEqual([]);
  }
});

test('research navigation and browser history preserve usable page scrolling', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#about')).toHaveCount(0);
  // Loaded on its own page: a jump right after a load can share that load's history entry.
  await page.goto('about:blank');
  await page.goto('/#research');
  await expect(page.locator('.ticket-picker')).toHaveAttribute('data-ready', '');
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
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/research/');
  await expect(page.getByRole('link', { name: 'Download workbook', exact: true })).toHaveCount(0);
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
  // Parsing applies the legacy-cover normalisation, so this is the cover the site renders.
  const note = researchSchema.parse(
    JSON.parse(readFileSync('src/content/research/showcase-images.json', 'utf8')),
  );
  const cover = note.cover;
  for (const route of ['/', '/research/', `/research/${note.slug}/`]) {
    await page.goto(route);
    const band = route.includes(note.slug);
    const art = band
      ? page.locator('.article-cover .research-art')
      : page.locator(`:is(.ticket, .card-link)[href="/research/${note.slug}/"] .research-art`);
    if (!cover && !band) {
      await expect(art.locator('.art-empty')).toHaveText('No cover image');
      continue;
    }
    await expect(art).toHaveAttribute('data-cover-type', cover?.type ?? 'none');
    // The note band shows the shared banner unless the cover is an image.
    if (band && cover?.type !== 'image') await expect(art).toHaveClass(/art-banner/);
    else if (cover?.type === 'scene')
      await expect(art).toHaveAttribute('data-cover-scene', cover.scene);
    if (cover?.type === 'image' && cover.dither?.enabled) {
      await art.scrollIntoViewIfNeeded();
      await expect(art.locator('canvas[data-ready]')).toBeVisible();
    } else {
      await expect(art.locator('img').first()).toBeVisible();
    }
  }
  const context = await browser.newContext({ javaScriptEnabled: false });
  const reading = await context.newPage();
  await reading.goto(new URL(`/research/${note.slug}/`, page.url()).href);
  await expect(reading.locator('.article-cover .research-art img').first()).toBeVisible();
  await context.close();
});
