// Usage: bun scripts/name-wrap-capture.ts <output-directory> <revision-label>
import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { startIsolatedApi, routeApi } from './helpers/isolated-api';
import { seedNameWrapFixture, LONG_FILE_NAME, LONG_PROJECT_NAME } from './helpers/name-wrap-fixture';
import { openLongName, openProjectPicker, openMoveProjectPicker } from './helpers/name-wrap-browser';
import { showSidebar } from './helpers/screen-tour';

const output = process.argv[2];
const revision = process.argv[3];
if (!output || !revision) throw Error('Supply an output directory and revision label.');
await mkdir(output, { recursive: true });
const api = await startIsolatedApi();
await seedNameWrapFixture(api);
const browser = await chromium.launch();
const captures: string[] = [];
try {
  for (const width of [390, 1440]) {
    for (const theme of ['light', 'dark']) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.addInitScript(theme => localStorage.setItem('workbench.theme', theme), theme);
      await routeApi(page, api);
      await openLongName(page);
      await page.locator('.tabs').getByRole('button', { name: 'Source', exact: true }).click();
      await expect(page.locator('.cm-editor')).toBeVisible();
      await expect(page.getByLabel('Document-level findings')).toContainText('declares no version');
      await expect(page.locator('.code-editor-checking')).toBeHidden();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const capture = async (screen: string) => {
        const filename = `${revision}-${width}-${theme}-${screen}.png`;
        await page.screenshot({ path: join(output, filename), animations: 'disabled' });
        captures.push(filename);
      };
      await capture('header');
      await showSidebar(page);
      await capture('projects');
      await openProjectPicker(page);
      await capture('picker');
      const picker = page.getByRole('button', { name: 'Project', exact: true });
      if (await picker.isVisible()) {
        await picker.click();
        await capture('picker-options');
      }
      await page.keyboard.press('Escape');
      const importDialog = page.getByRole('dialog', { name: 'Import', exact: true });
      if (await importDialog.isVisible()) await importDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
      await openMoveProjectPicker(page);
      await capture('move-picker');
      const movePicker = page.getByRole('button', { name: 'Target project', exact: true });
      if (await movePicker.isVisible()) {
        await movePicker.click();
        await capture('move-picker-options');
      }
      await page.close();
    }
  }
  await Bun.write(join(output, `${revision}-manifest.json`), JSON.stringify({ revision, file: LONG_FILE_NAME, project: LONG_PROJECT_NAME, captures }, null, 2));
} finally {
  await browser.close();
  await api.stop();
}
