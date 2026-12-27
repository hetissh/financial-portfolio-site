// Checks that Admin management lets each admin change only their own, permanent account.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('each admin changes only their own permanent account', async ({ page }) => {
  // Contrast is measured on settled colours, not while a control fades.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/admin/admins/');
  const rows = page.getByRole('region', { name: 'Admins' }).getByRole('listitem');
  await expect(rows).toHaveCount(2);
  const own = rows.filter({ hasText: '(you)' });
  await expect(own.getByRole('button', { name: /^Rename/ })).toBeVisible();
  await own.getByRole('button', { name: /^Change email/ }).click();
  await expect(page.getByRole('form', { name: 'Change your email' })).toBeVisible();
  await expect(rows.filter({ hasNotText: '(you)' }).getByRole('button')).toHaveCount(0);
  await expect(page.getByText('You can change only your own details.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your sign-in details' })).toHaveCount(0);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
  ).toEqual([]);
});

test('the server refuses changes to the other account and any removal', async ({ page }) => {
  await page.goto('/admin/admins/');
  const statuses = await page.evaluate(async () => {
    const save = (id: string, status: string) =>
      fetch(`/admin/api/admins/${id}/`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Changed', status, updatedAt: '2020-01-01T00:00:00.000Z' }),
      }).then((response) => response.status);
    return Promise.all([save('admin-2', 'active'), save('admin-2', 'disabled')]);
  });
  expect(statuses).toEqual([403, 403]);
});
