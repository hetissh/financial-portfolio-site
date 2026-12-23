// Checks production blockers and their links in the local admin.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('release checklist reports every production blocker with working actions and accessible layout', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/admin/');
  const release = page.getByRole('region', { name: 'Release readiness', exact: true });
  // Blockers are listed first with a text label; passed checks and notes are in the disclosure.
  const blockers = await release
    .locator('[data-list="blockers"]')
    .getByText('Blocking', { exact: true })
    .count();
  await expect(release).toContainText(
    blockers
      ? `${blockers} ${blockers === 1 ? 'check is' : 'checks are'} blocking a production build.`
      : 'Ready for a production build.',
  );
  await expect(release).toContainText('Profile approved');
  await expect(release).toContainText('Production address');
  await release.getByText('See all release checks', { exact: true }).click();
  await expect(release).toContainText('At least one published note');
  await expect(release).toContainText('Citations and résumé are optional.');
  for (const width of [320, 390, 1440]) {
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
  // The profile check links to its fix only while the copied profile is still unapproved.
  const approve = release.getByRole('link', { name: 'Edit profile', exact: true }).first();
  if (await approve.count()) await approve.click();
  else await page.goto('/admin/profile/');
  await expect(page.getByRole('checkbox', { name: /Approved for release/ })).toBeVisible();
  await page.goto('/admin/');
  const reopened = page.getByRole('region', { name: 'Release readiness', exact: true });
  await reopened.getByText('See all release checks', { exact: true }).click();
  await reopened.getByRole('link', { name: 'Create a note', exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('New research note');
  expect(errors).toEqual([]);
});
