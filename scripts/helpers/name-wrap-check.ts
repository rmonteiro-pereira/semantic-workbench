import { chromium, expect, type Page } from '@playwright/test';
import { startIsolatedApi, routeApi } from './isolated-api';
import { seedNameWrapFixture, LONG_FILE_NAME, LONG_PROJECT_NAME } from './name-wrap-fixture';
import { expectHeaderControls, expectWholeName, openLongName, openProjectPicker, openMoveProjectPicker } from './name-wrap-browser';
import { showSidebar } from './screen-tour';
import { treeRowProblems } from './tree-geometry';

/** Verifies full names and adjacent controls at phone and desktop widths in both themes. */
export async function checkNameWrapping() {
  expect(LONG_FILE_NAME.length).toBe(90);
  expect(LONG_PROJECT_NAME.length).toBe(70);
  const api = await startIsolatedApi();
  await seedNameWrapFixture(api);
  const browser = await chromium.launch();
  try {
    for (const width of [390, 768, 1440]) {
      for (const theme of ['light', 'dark']) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        await page.addInitScript(theme => localStorage.setItem('workbench.theme', theme), theme);
        await routeApi(page, api);
        await openLongName(page);
        await expectWholeName(page.locator('.workspace-title h1'), LONG_FILE_NAME);
        await expectHeaderControls(page);
        if (width > 650) await expectWholeName(page.locator('.header-meta-text').first(), LONG_PROJECT_NAME);
        await showSidebar(page);
        await expectWholeName(page.getByRole('button', { name: LONG_PROJECT_NAME, exact: true }).locator('span'), LONG_PROJECT_NAME);
        expect(await treeRowProblems(page)).toEqual([]);
        await checkProjectViews(page);
        await page.close();
        console.log(`PASS ${width}px ${theme}: full header, project and picker names with unobstructed controls`);
      }
    }
  } finally {
    await browser.close();
    await api.stop();
  }
}

async function checkProjectViews(page: Page) {
  await checkImportPicker(page);
  await checkMovePicker(page);
  await showSidebar(page);
  await expect(page.getByRole('treeitem', { name: 'Notes', exact: true }).getByRole('button', { name: 'note.yaml', exact: true })).toBeVisible();
  await page.getByRole('button', { name: `Actions for ${LONG_PROJECT_NAME}`, exact: true }).click();
  await page.getByRole('menuitem', { name: 'New file…', exact: true }).click();
  await expectWholeName(page.getByRole('heading', { name: `New file in ${LONG_PROJECT_NAME}`, exact: true }), `New file in ${LONG_PROJECT_NAME}`);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await showSidebar(page);
  await page.getByRole('button', { name: 'Mesh', exact: true }).click();
  const tile = page.locator('.mesh-view').getByRole('button', { name: LONG_PROJECT_NAME, exact: true });
  await expectWholeName(tile, LONG_PROJECT_NAME);
  await tile.click();
  await expectWholeName(page.locator('.mesh-details h3'), LONG_PROJECT_NAME);
}

async function checkImportPicker(page: Page) {
  await openProjectPicker(page);
  const picker = page.getByRole('button', { name: 'Project', exact: true });
  await expectWholeName(picker.locator('.project-picker-name'), LONG_PROJECT_NAME);
  expect((await picker.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await picker.click();
  const optionHeights = await page
    .getByRole('menu', { name: 'Project', exact: true })
    .getByRole('menuitem')
    .evaluateAll(options => options.map(option => option.getBoundingClientRect().height));
  expect(Math.min(...optionHeights)).toBeGreaterThanOrEqual(44);
  await expectWholeName(page.getByRole('menu', { name: 'Project', exact: true }).getByRole('menuitem', { name: LONG_PROJECT_NAME, exact: true }).locator('span'), LONG_PROJECT_NAME);
  await page.getByRole('menuitem', { name: LONG_PROJECT_NAME, exact: true }).click();
  await page.getByRole('dialog', { name: 'Import', exact: true }).getByRole('button', { name: 'Cancel', exact: true }).click();
}

async function checkMovePicker(page: Page) {
  await showSidebar(page);
  await openMoveProjectPicker(page);
  const movePicker = page.getByRole('button', { name: 'Target project', exact: true });
  await expectWholeName(movePicker.locator('.project-picker-name'), LONG_PROJECT_NAME);
  await movePicker.click();
  await expect(page.getByRole('dialog', { name: 'Move note.yaml', exact: true })).toBeVisible();
  await expectWholeName(page.getByRole('menu', { name: 'Target project', exact: true }).getByRole('menuitem', { name: LONG_PROJECT_NAME, exact: true }).locator('span'), LONG_PROJECT_NAME);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Move note.yaml', exact: true }).getByRole('button', { name: 'Cancel', exact: true }).click();
}
