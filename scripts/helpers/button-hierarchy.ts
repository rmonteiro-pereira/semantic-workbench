// Checks the button hierarchy: one main action per area.
import type { Page } from '@playwright/test';

/**
 * Lists the areas inside `within` that show more than one primary button. An area is the nearest
 * dialog, form, section or aside around the button; each should have at most one main action.
 */
export async function primaryButtonProblems(page: Page, within = 'body'): Promise<string[]> {
  return page.evaluate(root => {
    const scope = document.querySelector(root) ?? document.body;
    const byArea = new Map<Element, string[]>();
    for (const button of scope.querySelectorAll<HTMLButtonElement>('button.primary')) {
      if (!button.getClientRects().length || getComputedStyle(button).visibility === 'hidden') continue;
      const area = button.closest('dialog, [role=dialog], form, section, aside, main') ?? scope;
      byArea.set(area, [...(byArea.get(area) ?? []), (button.getAttribute('aria-label') ?? button.textContent ?? '').trim()]);
    }
    const problems: string[] = [];
    for (const [area, labels] of byArea) {
      if (labels.length < 2) continue;
      const name = area.getAttribute('aria-label') ?? area.querySelector('h1, h2, h3')?.textContent?.trim() ?? area.tagName.toLowerCase();
      problems.push(`"${name}" has ${labels.length} primary buttons: ${labels.join(', ')}`);
    }
    return problems;
  }, within);
}
