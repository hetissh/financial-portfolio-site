// Finds the admin header's navigation on any viewport, opening the phone menu when it holds it.
import type { Page } from '@playwright/test';

/**
 * Below 1024 px the Admin navigation lives in the header's menu (a <details>), whose content
 * is hidden until it opens. This opens the menu when its toggle is showing and closed, then
 * returns the navigation, so the same assertions run on desktop and phone projects.
 */
export async function adminNavigation(page: Page) {
  const menu = page.getByRole('banner').locator('details.mobile-nav');
  if (
    (await menu.isVisible()) &&
    !(await menu.evaluate((node) => (node as HTMLDetailsElement).open))
  ) {
    await menu.locator('summary').click();
  }
  return page.getByRole('navigation', { name: 'Admin', exact: true });
}
