import { expect, type Locator, type Page } from '@playwright/test';
import { appUrl } from './base-url';
import { showSidebar } from './screen-tour';
import { addProjectItem } from './sidebar-menus';
import { LONG_FILE_NAME, LONG_PROJECT_NAME } from './name-wrap-fixture';

/** Measures the actual text box, including clipping styles that hide overflow geometrically. */
export async function expectWholeName(locator: Locator, name: string) {
  await expect(locator).toHaveText(name);
  const geometry = await locator.evaluate(element => {
    const style = getComputedStyle(element);
    return {
      horizontal: element.scrollWidth <= element.clientWidth,
      vertical: element.scrollHeight <= element.clientHeight,
      textOverflow: style.textOverflow,
      lineClamp: style.webkitLineClamp,
      overflowX: style.overflowX,
      overflowY: style.overflowY,
    };
  });
  expect(geometry).toEqual({ horizontal: true, vertical: true, textOverflow: 'clip', lineClamp: 'none', overflowX: 'visible', overflowY: 'visible' });
}

/** Opens the frozen long-name file through the Projects tree. */
export async function openLongName(page: Page) {
  await page.goto(appUrl());
  await showSidebar(page);
  const project = page.getByRole('treeitem', { name: LONG_PROJECT_NAME, exact: true });
  if ((await project.getAttribute('aria-expanded')) === 'false') {
    await project.getByRole('button', { name: LONG_PROJECT_NAME, exact: true }).click();
  }
  await project.getByRole('button', { name: LONG_FILE_NAME, exact: true }).click();
  await expect(page.locator('.workspace-title h1')).toHaveText(LONG_FILE_NAME);
}

/** Opens the project destination picker without choosing files or changing workspace data. */
export async function openProjectPicker(page: Page) {
  await (await addProjectItem(page, 'Import files')).click();
  await page.getByRole('radio', { name: /An existing project/ }).check();
  await expect(page.getByRole('dialog', { name: 'Import', exact: true })).toBeVisible();
}

/** Keeps each visible header control inside its header and clear of the title. */
export async function expectHeaderControls(page: Page) {
  const problems = await page.locator('header.workspace-header').evaluate(header => {
    const title = header.querySelector('h1')!.getBoundingClientRect();
    const bounds = header.getBoundingClientRect();
    return [...header.querySelectorAll('button')]
      .filter(button => {
        const box = button.getBoundingClientRect();
        if (!box.width || !box.height) return false;
        return (
          box.left < bounds.left ||
          box.right > bounds.right ||
          box.top < bounds.top ||
          box.bottom > bounds.bottom ||
          (box.left < title.right && box.right > title.left && box.top < title.bottom && box.bottom > title.top)
        );
      })
      .map(button => button.getAttribute('aria-label') ?? button.textContent);
  });
  expect(problems).toEqual([]);
}

/** Opens a file move with the long-name project as its destination. */
export async function openMoveProjectPicker(page: Page) {
  await showSidebar(page);
  const notes = page.getByRole('treeitem', { name: 'Notes', exact: true });
  if ((await notes.getAttribute('aria-expanded')) === 'false') {
    await notes.getByRole('button', { name: 'Notes', exact: true }).click();
  }
  await showSidebar(page);
  await notes.getByRole('button', { name: 'Actions for note.yaml in Notes', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Move', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Move note.yaml', exact: true })).toBeVisible();
}
