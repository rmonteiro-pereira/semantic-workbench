// Measures project tree rows for clipped text, overlapping controls and usable hit areas.
import type { Page } from '@playwright/test';
// Row controls need at least 28 px hit areas. Names wrap inside their column so they never
// run underneath the action icons.
/** Returns project row clipping, overlap and hit-area problems from the page. */
export async function treeRowProblems(page: Page) {
  return page.evaluate(() => {
    const problems: string[] = [];
    const sidebar = document.querySelector('.workspace-sidebar')!.getBoundingClientRect();
    const rows = [...document.querySelectorAll<HTMLElement>('.project-tree .tree-row')];
    if (!rows.length) problems.push('no tree rows');
    for (const row of rows) {
      const rect = row.getBoundingClientRect();
      const label = row.querySelector('button')?.getAttribute('aria-label') ?? row.textContent;
      const name = row.querySelector<HTMLElement>('.project-toggle,.document')!;
      const del = row.querySelector<HTMLElement>('.row-delete');
      const menu = row.querySelector<HTMLElement>('.item-menu-toggle');
      if (!del || !menu) {
        problems.push(`${label}: missing delete or menu button`);
        continue;
      }
      const boxes = [name, del, menu].map(e => e.getBoundingClientRect());
      const text = name.querySelector('span')!.getBoundingClientRect();
      if (rect.right > sidebar.right + 0.5 || rect.left < sidebar.left - 0.5) problems.push(`${label}: row leaves the sidebar`);
      for (const box of boxes) if (box.left < rect.left - 0.5 || box.right > rect.right + 0.5) problems.push(`${label}: control leaves its row`);
      for (let i = 0; i < 3; i++)
        for (let j = i + 1; j < 3; j++) {
          const firstBox = boxes[i];
          const secondBox = boxes[j];
          if (firstBox.left < secondBox.right - 0.5 && secondBox.left < firstBox.right - 0.5 && firstBox.top < secondBox.bottom - 0.5 && secondBox.top < firstBox.bottom - 0.5)
            problems.push(`${label}: controls ${i} and ${j} overlap`);
        }
      for (const box of boxes.slice(1)) if (box.width < 28 || box.height < 28) problems.push(`${label}: icon hit area ${box.width}×${box.height}`);
      if (text.right > boxes[1].left + 0.5) problems.push(`${label}: name runs under the delete icon`);
    }
    return problems;
  });
}
