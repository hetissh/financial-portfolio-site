// Checks admin colour contrast, responsive layout, and the admin shell's separation from the public chrome.
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { adminNavigation } from './admin-nav';

const accessible = async (page: Page) => {
  await expect.poll(() => page.title()).not.toBe('');
  // Contrast is measured on settled text, not on the fade-in.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
};

test('admin shell stays readable and hands over to the public chrome on View site', async ({
  page,
}) => {
  await page.goto('/admin/');
  // The admin shares the Working Papers paper ground but none of the visitor chrome.
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 248, 251)');
  await expect(page.locator('.site-header')).toHaveCount(0);
  await expect(page.locator('.contact-shell')).toHaveCount(0);
  await expect(page.locator('.site-footer')).toHaveCount(0);
  await expect(page.locator('main')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  // The header and page title share the navy stage of the public pages.
  await expect(page.getByRole('banner')).toHaveCSS('background-color', 'rgb(15, 23, 48)');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('color', 'rgb(255, 255, 255)');
  const nav = await adminNavigation(page);
  await expect(nav.getByRole('link', { name: 'Overview', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
  }
  await accessible(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  // View site and Sign out sit beside the Admin navigation in the header, not inside it.
  await page.getByRole('banner').getByRole('link', { name: 'View site', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(nav).toHaveCount(0);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 248, 251)');
  await expect(page.locator('.capsule')).toHaveCSS('background-color', 'rgb(15, 23, 48)');
  await page.goBack();
  await expect(nav).toBeVisible();
  await expect(page.locator('.site-header')).toHaveCount(0);
});

test('the phone menu signs the admin out', async ({ page }) => {
  // The logout request is intercepted, so the session other tests share stays valid.
  await page.setViewportSize({ width: 390, height: 844 });
  let method: string | undefined;
  await page.route('**/api/admin-auth/logout/', async (route) => {
    method = route.request().method();
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Signed out</p>' });
  });
  await page.goto('/admin/');
  await adminNavigation(page);
  await page.getByRole('banner').getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByText('Signed out')).toBeVisible();
  expect(method).toBe('POST');
});

test('profile controls, validation, focus and success keep distinct accessible colours', async ({
  page,
}) => {
  await page.goto('/admin/profile/');
  const name = page.getByRole('textbox', { name: 'Portfolio title', exact: true });
  await expect(name).toBeEnabled();
  await expect(name).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  // Field edges use --wp-control-strong (3:1 against white), not the board's lighter hairline.
  await expect(name).toHaveCSS('border-top-color', 'rgb(122, 131, 156)');
  await name.focus();
  await expect(name).toHaveCSS('outline-color', 'rgb(47, 79, 214)');
  await expect(page.locator('#field-logo label:has(input:checked)')).toHaveCSS(
    'border-color',
    'rgb(47, 79, 214)',
  );
  const email = page.getByLabel('Contact email', { exact: false });
  const original = await email.inputValue();
  await email.fill('invalid');
  await page.getByRole('button', { name: 'Save changes', exact: true }).first().click();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toHaveCSS('border-top-color', 'rgb(179, 38, 30)');
  await accessible(page);
  await email.fill(original);
  await page.getByRole('button', { name: 'Save changes', exact: true }).first().click();
  await expect(page.getByRole('status')).toContainText('Changes saved');
  await expect(page.getByRole('status')).toHaveCSS('color', 'rgb(15, 115, 66)');
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
  }
  await accessible(page);
});

test('Homepage editor saves the card title, description, and research intro across the public site', async ({
  page,
}) => {
  await page.goto('/admin/home/');
  await expect(
    (await adminNavigation(page)).getByRole('link', { name: 'Homepage' }),
  ).toHaveAttribute('aria-current', 'page');
  const title = page.getByRole('textbox', { name: 'Portfolio title' });
  const description = page.getByRole('textbox', { name: 'Introduction', exact: true });
  const first = page.getByRole('textbox', { name: 'Research introduction, first line' });
  const second = page.getByRole('textbox', { name: 'Research introduction, second line' });
  const paintingHeading = page.getByRole('textbox', { name: /^Painting heading/ });
  const paintingText = page.getByRole('textbox', { name: /^Painting text/ });
  await expect(title).toBeEnabled();
  const original = {
    title: await title.inputValue(),
    description: await description.inputValue(),
    first: await first.inputValue(),
    second: await second.inputValue(),
    paintingHeading: await paintingHeading.inputValue(),
    paintingText: await paintingText.inputValue(),
  };
  await title.fill('A sharper view');
  await description.fill('Research behind a better decision.');
  await first.fill('Numbers start the story.');
  await second.fill('Questions take it further.');
  await paintingHeading.fill('Ask what it is worth.');
  await paintingText.fill('Then ask what would change your mind.');
  await expect(page.locator('aside')).toContainText('A sharper view');
  await page.getByRole('button', { name: 'Save changes', exact: true }).first().click();
  await expect(page.getByRole('status')).toContainText('Changes saved');
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('A sharper view');
  await expect(page.getByRole('link', { name: 'A sharper view home' })).toBeVisible();
  await expect(page.locator('#research .section-lead')).toContainText('Questions take it further.');
  // Words over the painting wait below the window, then fade in once scrolled to.
  const words = page.getByRole('heading', { name: 'Ask what it is worth.' });
  await expect(words).toHaveAttribute('data-reveal-state', 'waiting');
  await words.scrollIntoViewIfNeeded();
  await expect(words).toHaveAttribute('data-reveal-state', 'in');
  await expect(words).toHaveCSS('opacity', '1');
  await expect(page.locator('.model-words p')).toHaveText('Then ask what would change your mind.');
  await expect(page).toHaveTitle(/A sharper view/);
  await page.goto('/admin/home/');
  await expect(title).toHaveValue('A sharper view');
  await title.fill(original.title);
  await description.fill(original.description);
  await first.fill(original.first);
  await second.fill(original.second);
  await paintingHeading.fill(original.paintingHeading);
  await paintingText.fill(original.paintingText);
  await page.getByRole('button', { name: 'Save changes', exact: true }).first().click();
  await expect(page.getByRole('status')).toContainText('Changes saved');
});

test('research card and saved article previews retain the public colours and cover', async ({
  page,
}) => {
  await page.goto('/admin/research/qa-images/');
  const editorArt = page.locator('aside .research-art');
  // Cover art is ink on paper, so the admin chrome must not tint it.
  const colour = await editorArt.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(colour).toBe('rgb(247, 248, 251)');
  const coverType = await editorArt.getAttribute('data-cover-type');
  await expect(page.locator('aside .research-card h3')).toHaveCSS('color', 'rgb(15, 23, 48)');
  await expect(page.locator('aside .research-card p')).toHaveCSS('color', 'rgb(95, 103, 128)');
  await accessible(page);
  // Rich image content may be normalised by the editor, triggering its unsaved-change guard.
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('link', { name: /^Preview(?: last saved version)?$/ }).click();
  await expect(page).toHaveURL(/\/admin\/research\/qa-images\/preview\/$/);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 248, 251)');
  // The preview sits under the admin header, never the public one.
  await expect(page.locator('.site-header')).toHaveCount(0);
  const previewArt = page.locator('.article-cover .research-art');
  await expect(previewArt).toHaveCSS('background-color', colour);
  // The note band shows the saved image cover, or the shared banner for scenes and no cover.
  if (coverType === 'image') await expect(previewArt).toHaveAttribute('data-cover-type', 'image');
  else await expect(previewArt).toHaveClass(/art-banner/);
  await expect(page.locator('.article-question')).toHaveCSS(
    'border-bottom-color',
    'rgb(221, 226, 236)',
  );
  await accessible(page);
  await page.getByRole('link', { name: 'Open public page', exact: true }).click();
  await expect(page).not.toHaveURL(/\/admin\//);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 248, 251)');
  await expect(page.locator('.capsule')).toHaveCSS('background-color', 'rgb(15, 23, 48)');
  await expect(page.locator('.article-cover .research-art')).toHaveCSS('background-color', colour);
});

test('mobile archive expansion reveals the remaining notes and keeps keyboard focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/research/');
  const cards = page.locator('.research-grid .card-link');
  const visible = cards.filter({ visible: true });
  await expect(visible).toHaveCount(4);
  await page.getByRole('button', { name: /Show all \d+ notes/ }).press('Enter');
  await expect(cards.nth(4)).toBeFocused();
  await expect(visible).toHaveCount(await cards.count());
  await page.getByRole('searchbox', { name: 'Search notes' }).fill('Evidence in pictures');
  await expect(visible).toHaveCount(1);
  await expect(visible.first()).toHaveAttribute('href', '/research/showcase-images/');
});
