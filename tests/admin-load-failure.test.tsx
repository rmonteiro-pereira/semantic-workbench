// When an Admin area cannot load, it says so once, gives the reason once and offers one retry.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { chromium, type Browser, type Page } from '@playwright/test';
import { ADMIN_HARNESS_URL, adminMockState, openAdminHarness } from './helpers/admin-api-mock';
import { openAdminPage } from '../scripts/helpers/admin-browser';

let browser: Browser | undefined;

beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
});

/** Opens one Admin area at phone width while the server refuses the area's list with a 503. */
async function openFailingArea(area: string, failingPath: string): Promise<Page> {
  const page = await browser!.newPage({ viewport: { width: 390, height: 844 } });
  await openAdminHarness(page, adminMockState());
  await page.route(ADMIN_HARNESS_URL + failingPath.replace(/^\//, ''), route => route.fulfill({ status: 503, json: {} }));
  await openAdminPage(page);
  // Not through adminArea, which expects the area to open without an alert.
  await page.getByRole('navigation', { name: 'Admin sections', exact: true }).getByRole('link', { name: area, exact: true }).click();
  return page;
}

/** The buttons in the area that load its list again. */
function retryButtons(page: Page) {
  return page.locator('.admin-content').getByRole('button', { name: /^(Try again|Refresh connections|Reload agent programs)$/ });
}

test('a failed connection list reads as one sentence with one retry', async () => {
  const page = await openFailingArea('Agent connections', '/api/admin/connections');
  const alert = page.locator('.admin-content').getByRole('alert');
  await alert.waitFor();
  expect(await alert.locator('p').innerText()).toBe('Could not load connections. The server answered with status 503.');
  expect(await retryButtons(page).allInnerTexts()).toEqual(['Try again']);
  await page.close();
});

test('a failed agent program list offers only the status retry', async () => {
  const page = await openFailingArea('Agent programs', '/api/admin/programs');
  await page.locator('.admin-content').getByRole('alert').waitFor();
  expect(await retryButtons(page).allInnerTexts()).toEqual(['Try again']);
  await page.close();
});
