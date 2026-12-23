// Exercises guarded admin editing, navigation, uploads, and conflict handling.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import * as XLSX from 'xlsx';
import { adminNavigation } from './admin-nav';

async function save(page: Page, name: string) {
  const response = page.waitForResponse(
    (response) =>
      response.url().includes('/admin/api/') &&
      ['PUT', 'POST'].includes(response.request().method()),
  );
  await page.getByRole('button', { name, exact: true }).click();
  await response;
}

test('create, attach sheets, publish, rename, reset, and trash research', async ({
  page,
  request,
}, info) => {
  const slug = `workflow-${info.project.name}`;
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/admin/');
  await page.getByRole('link', { name: 'New research note', exact: true }).first().click();
  await save(page, 'Save draft');
  await expect(page.locator('main [role=alert]')).toContainText('before saving');
  await page.getByLabel('Title', { exact: true }).fill(`Workflow ${info.project.name}`);
  await page.getByLabel('URL slug', { exact: true }).fill(slug);
  await page
    .getByLabel('Summary', { exact: true })
    .fill('Temporary research for browser verification.');
  await page.getByLabel('Category', { exact: true }).fill('Test');
  await page
    .getByLabel('Opening line (optional)', { exact: true })
    .fill('Can this model be read and downloaded?');
  await page.getByLabel('Heading', { exact: true }).fill('Research evidence');
  await page
    .getByLabel('Paragraphs', { exact: true })
    .fill('Evidence from an isolated browser test.\n\nA second paragraph.');
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Metric', 'Value'],
    ['Revenue', 120],
    ['Profit', 30],
  ]);
  sheet.B3 = { t: 'n', v: 30, f: 'B2*0.25' };
  XLSX.utils.book_append_sheet(book, sheet, 'Model');
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet([
      ['Question', 'Evidence'],
      ['Growth', 'Example only'],
    ]),
    'Notes',
  );
  const bytes = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
  await page.getByLabel('Upload a workbook', { exact: true }).setInputFiles({
    name: 'Test model.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: bytes,
  });
  await expect(page.getByLabel('Sheet 1 name')).toHaveValue('Test model');
  await page.getByRole('button', { name: 'Connect a Google Sheet', exact: true }).click();
  await page.getByLabel('Google Sheet name', { exact: true }).fill('Shared assumptions');
  await page
    .getByLabel('Google Sheets sharing link')
    .fill('https://docs.google.com/spreadsheets/d/example-id/edit#gid=0');
  await page.getByRole('button', { name: 'Attach Google Sheet', exact: true }).click();
  await save(page, 'Save draft');
  await expect(page).toHaveURL(/\/admin\/research\/note-\d+\/$/);
  const editUrl = page.url();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
    `Workflow ${info.project.name}`,
  );
  await page.reload();
  await expect(page.getByLabel('Sheet 1 name')).toHaveValue('Test model');
  await page.getByRole('link', { name: 'Preview', exact: true }).click();
  // The editor shows the same title in its head and card, so wait for the preview itself.
  await expect(page).toHaveURL(/\/preview\/$/);
  await expect(
    page.getByRole('heading', { name: `Workflow ${info.project.name}`, exact: true }),
  ).toBeVisible();
  // The workbook window is open by default; the fx bar starts on the first formula.
  await expect(page.getByRole('cell', { name: '120', exact: true })).toBeVisible();
  await expect(page.locator('.workbook-formula')).toContainText('=B2*0.25');
  const notesTab = page.getByRole('tab', { name: 'Notes', exact: true });
  await page.getByRole('tab', { name: 'Model', exact: true }).press('ArrowRight');
  await expect(notesTab).toBeFocused();
  await expect(notesTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('rowheader', { name: 'Growth', exact: true })).toBeVisible();
  const href = await page
    .getByRole('link', { name: 'Download workbook', exact: true })
    .getAttribute('href');
  const download = await request.get(href!);
  expect(download.status()).toBe(200);
  expect((await download.body()).equals(bytes)).toBe(true);
  await expect(page.getByRole('link', { name: 'Open sheet', exact: true })).toHaveAttribute(
    'href',
    'https://docs.google.com/spreadsheets/d/example-id/edit#gid=0',
  );
  await page.goto(`/research/${slug}/`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('off the page');
  await page.goto(editUrl);
  // Publish both moves the status radio and saves; the head then offers 'Publish changes'.
  await save(page, 'Publish');
  await expect(page.getByRole('radio', { name: /^Published/ })).toBeChecked();
  await expect(page.getByRole('status')).toContainText('Saved to');
  await page.goto(`/research/${slug}/`);
  await expect(
    page.getByRole('heading', { name: `Workflow ${info.project.name}`, exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sources', exact: true })).toHaveCount(0);
  await page.goto(editUrl);
  await page.getByRole('button', { name: 'Add a source', exact: true }).click();
  await page.getByLabel('Source 1 Title', { exact: true }).fill('SEC');
  await page.getByLabel('Source 1 URL', { exact: true }).fill('https://www.sec.gov/');
  await save(page, 'Publish changes');
  await expect(page.getByRole('status')).toContainText('Saved to');
  await page.goto(`/research/${slug}/`);
  await expect(
    page.getByRole('heading', { name: `Workflow ${info.project.name}`, exact: true }),
  ).toBeVisible();
  await page.goto(editUrl);
  await page.getByLabel('URL slug', { exact: true }).fill(`${slug}-renamed`);
  await save(page, 'Publish changes');
  await expect(page.getByRole('status')).toContainText(`${slug}-renamed.json`);
  // A second save after a rename must keep the new record version.
  await page.getByLabel('Summary', { exact: true }).fill('Edited after renaming.');
  await save(page, 'Publish changes');
  await expect(page.getByRole('status')).toContainText('Saved to');
  await page.goto(`/research/${slug}-renamed/`);
  await expect(page.getByText('Edited after renaming.', { exact: true })).toBeVisible();
  await page.goto(editUrl);
  await page.getByLabel('Title', { exact: true }).fill('Unsaved title');
  page.once('dialog', (dialog) => dialog.dismiss());
  await (await adminNavigation(page)).getByRole('link', { name: 'Profile', exact: true }).click();
  await expect(page).toHaveURL(editUrl);
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Unsaved title');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Reset edits', exact: true }).click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
    `Workflow ${info.project.name}`,
  );
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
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
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Remove note', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/$/);
  await expect(
    page.getByRole('link', { name: `Workflow ${info.project.name}`, exact: true }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('profile validation, connection failure recovery, stale-tab conflict and keyboard saving', async ({
  page,
  context,
}) => {
  await page.goto('/admin/profile/');
  await expect(page.getByLabel('Monogram', { exact: true })).toHaveAttribute(
    'placeholder',
    'Up to 3 characters',
  );
  // Portfolio title and Role share a row on wider screens and stack, aligned, on phones.
  const titleBox = await page.getByLabel('Portfolio title', { exact: true }).boundingBox();
  const roleBox = await page.getByLabel('Role', { exact: true }).boundingBox();
  if (await page.evaluate(() => matchMedia('(min-width: 761px)').matches))
    expect(Math.abs(titleBox!.y - roleBox!.y)).toBeLessThan(1);
  else expect(Math.abs(titleBox!.x - roleBox!.x)).toBeLessThan(1);
  expect(Math.abs(titleBox!.height - roleBox!.height)).toBeLessThan(1);
  await page.goto('/admin/home/');
  const original = await page.getByLabel('Introduction', { exact: true }).inputValue();
  await page.getByLabel('Introduction', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Save changes', exact: true }).first().click();
  await expect(page.locator('main [role=alert]')).toContainText('Introduction');
  await page.getByLabel('Introduction', { exact: true }).fill('An unsaved introduction');
  await page.route('**/admin/api/profile/', (route) => route.abort());
  await page.getByRole('button', { name: 'Save changes', exact: true }).first().click();
  await expect(page.locator('main [role=alert]')).toContainText('Could not connect');
  await expect(
    page.getByRole('button', { name: 'Save changes', exact: true }).first(),
  ).toBeEnabled();
  await expect(page.getByLabel('Introduction', { exact: true })).toHaveValue(
    'An unsaved introduction',
  );
  await page.unroute('**/admin/api/profile/');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Reset edits', exact: true }).click();
  await expect(page.getByLabel('Introduction', { exact: true })).toHaveValue(original);
  const other = await context.newPage();
  // Contrast is measured on settled colours, not while a button fades from disabled to enabled.
  await other.emulateMedia({ reducedMotion: 'reduce' });
  await other.goto('/admin/home/');
  await other.getByLabel('Introduction', { exact: true }).fill('A newer introduction');
  await other.getByRole('button', { name: 'Save changes', exact: true }).first().click();
  await expect(other.getByRole('status')).toContainText('Changes saved');
  await page.getByLabel('Introduction', { exact: true }).fill('A stale introduction');
  await page.getByRole('button', { name: 'Save changes', exact: true }).first().click();
  await expect(page.locator('main [role=alert]')).toContainText('another tab or editor');
  await other.getByLabel('Introduction', { exact: true }).fill(original);
  await other
    .getByLabel('Introduction', { exact: true })
    .press(process.platform === 'darwin' ? 'Meta+s' : 'Control+s');
  await expect(other.getByRole('status')).toContainText('Changes saved');
  await other.reload();
  await expect(other.getByLabel('Introduction', { exact: true })).toHaveValue(original);
  // The saved value is in the server's HTML; scan only once the fields are ready to use.
  await expect(other.getByLabel('Introduction', { exact: true })).toBeEnabled();
  expect(
    (
      await new AxeBuilder({ page: other })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await other.close();
});

test('malformed save responses leave profile edits available for retry', async ({ page }) => {
  await page.goto('/admin/home/');
  const introduction = page.getByLabel('Introduction', { exact: true });
  const original = await introduction.inputValue();
  await introduction.fill('An introduction awaiting a valid save response');
  await page.route('**/admin/api/profile/', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"record":null}' }),
  );
  await page.getByRole('button', { name: 'Save changes', exact: true }).first().click();
  await expect(page.locator('main [role=alert]')).toContainText('incomplete save response');
  await expect(introduction).toHaveValue('An introduction awaiting a valid save response');
  await page.unroute('**/admin/api/profile/');
  await page.getByRole('button', { name: 'Save changes', exact: true }).first().click();
  await expect(page.getByRole('status')).toContainText('Changes saved');
  await introduction.fill(original);
  await page.getByRole('button', { name: 'Save changes', exact: true }).first().click();
  await expect(page.getByRole('status')).toContainText('Changes saved');
});

test('local origin checks, upload errors, and admin navigation', async ({ page, request }) => {
  const response = await request.put('/admin/api/profile/', {
    headers: { Origin: 'https://attacker.test' },
    data: {},
  });
  expect(response.status()).toBe(403);
  const malformed = await request.put('/admin/api/profile/', {
    headers: { Origin: 'http://127.0.0.1:4186', 'Content-Type': 'application/json' },
    data: Buffer.from('{'),
  });
  expect(malformed.status()).toBe(400);
  await page.goto('/admin/');
  const adminNav = await adminNavigation(page);
  await expect(adminNav.getByRole('link', { name: 'Profile' })).toBeVisible();
  await expect(adminNav.getByRole('link', { name: 'New note', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'New research note', exact: true }).first().click();
  await expect(page).toHaveURL(/\/admin\/research\/new\/$/);
  await expect(
    (await adminNavigation(page)).getByRole('link', { name: 'Research', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(page.getByLabel('Tags', { exact: false })).toHaveAccessibleDescription(
    'Separate tags with commas.',
  );
  await page.getByLabel('Upload a workbook', { exact: true }).setInputFiles({
    name: 'fake.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from('not a workbook'),
  });
  await expect(page.locator('main [role=alert]')).toContainText('valid .xlsx');
  await expect(page.getByRole('button', { name: 'Save draft', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Connect a Google Sheet', exact: true }).click();
  await page.getByLabel('Google Sheet name', { exact: true }).fill('Unsafe link');
  await page.getByLabel('Google Sheets sharing link').fill('https://attacker.test');
  await page.getByRole('button', { name: 'Attach Google Sheet', exact: true }).click();
  await expect(page.locator('main [role=alert]')).toContainText('valid Google Sheets');
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
});

test('a note saved without a cover shows its numbered tile throughout research', async ({
  page,
}) => {
  await page.goto('/admin/research/note-01/');
  const preview = page.locator('aside .research-art');
  const save = page.getByRole('button', { name: 'Save example', exact: true });
  // The previous browser project can have already removed this fixture's cover.
  if (!(await preview.getAttribute('data-cover-type'))) {
    await page.getByRole('button', { name: 'Choose Books scene', exact: true }).click();
    await save.click();
    await expect(page.getByRole('status').filter({ hasText: 'Saved to' })).toBeVisible();
    await page.reload();
  }
  await page.getByRole('button', { name: 'Use no cover', exact: true }).click();
  await expect(preview).toHaveClass(/art-fallback/);
  await save.click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved to' })).toBeVisible();
  await page.reload();
  await expect(preview).toHaveClass(/art-fallback/);
  await page.goto('/research/');
  const card = page.locator('.card-link[href="/research/beyond-the-bottom-line/"] .research-art');
  await expect(card.locator('.art-empty')).toHaveText('No cover image');
  await expect(card.locator('.art-number')).toHaveText(
    (await card.getAttribute('data-note-number'))!,
  );
  await page.goto('/research/beyond-the-bottom-line/');
  await expect(page.locator('.article-cover .research-art')).toHaveClass(/art-banner/);
});
