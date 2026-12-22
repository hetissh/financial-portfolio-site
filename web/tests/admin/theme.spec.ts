// Checks admin color contrast, responsive layout, and public palette isolation.
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const accessible = async (page: Page) => {
  await expect.poll(() => page.title()).not.toBe('');
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
};

test('admin palette stays readable and does not follow View site into the public routes', async ({
  page,
}) => {
  await page.goto('/admin/');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(45, 53, 197)');
  await expect(page.locator('main')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const nav = page.getByRole('navigation', { name: 'Admin', exact: true });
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
  await nav.getByRole('link', { name: 'View site', exact: false }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(nav).toHaveCount(0);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 248, 251)');
  await expect(page.locator('.site-header')).toHaveCSS('background-color', 'rgb(247, 248, 251)');
  await expect(page.locator('.monogram').first()).toHaveCSS('color', 'rgb(15, 23, 48)');
  await page.goBack();
  await expect(nav).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(45, 53, 197)');
});

test('profile controls, validation, focus and success keep distinct accessible colours', async ({
  page,
}) => {
  await page.goto('/admin/profile/');
  const name = page.getByRole('textbox', { name: 'Name', exact: true });
  await expect(name).toBeEnabled();
  await expect(name).toHaveCSS('background-color', 'rgb(248, 244, 235)');
  await name.focus();
  await expect(name).toHaveCSS('outline-color', 'rgb(20, 112, 85)');
  await expect(page.locator('#field-logo label:has(input:checked)')).toHaveCSS(
    'border-color',
    'rgb(20, 112, 85)',
  );
  const email = page.getByLabel('Contact email', { exact: false });
  const original = await email.inputValue();
  await email.fill('invalid');
  await page.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toHaveCSS('border-top-color', 'rgb(169, 60, 50)');
  await accessible(page);
  await email.fill(original);
  await page.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Profile saved');
  await expect(page.getByRole('status')).toHaveCSS('color', 'rgb(12, 107, 80)');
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
    page
      .getByRole('navigation', { name: 'Admin', exact: true })
      .getByRole('link', { name: 'Homepage' }),
  ).toHaveAttribute('aria-current', 'page');
  const title = page.getByRole('textbox', { name: 'Portfolio title' });
  const description = page.getByRole('textbox', { name: 'Introduction', exact: true });
  const first = page.getByRole('textbox', { name: 'Research introduction, first line' });
  const second = page.getByRole('textbox', { name: 'Research introduction, second line' });
  await expect(title).toBeEnabled();
  const original = {
    title: await title.inputValue(),
    description: await description.inputValue(),
    first: await first.inputValue(),
    second: await second.inputValue(),
  };
  await title.fill('A sharper view');
  await description.fill('Research behind a better decision.');
  await first.fill('Numbers start the story.');
  await second.fill('Questions take it further.');
  await expect(page.locator('aside')).toContainText('A sharper view');
  await page.getByRole('button', { name: 'Save homepage', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Profile saved');
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('A sharper view');
  await expect(page.getByRole('link', { name: 'A sharper view home' })).toBeVisible();
  await expect(page.locator('#research .section-intro')).toContainText(
    'Questions take it further.',
  );
  await expect(page).toHaveTitle(/A sharper view/);
  await page.goto('/admin/home/');
  await expect(title).toHaveValue('A sharper view');
  await title.fill(original.title);
  await description.fill(original.description);
  await first.fill(original.first);
  await second.fill(original.second);
  await page.getByRole('button', { name: 'Save homepage', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Profile saved');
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
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(45, 53, 197)');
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
  await expect(page.locator('.site-header')).toHaveCSS('background-color', 'rgb(247, 248, 251)');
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
