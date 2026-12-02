// Checks that every control a person taps has a hit area of at least 44 × 44 px.
import type { Page } from '@playwright/test';

/** The smallest hit area, in CSS pixels, a control may have where the touch rule applies. */
export const TOUCH_TARGET_PX = 44;

/** Everything a person can tap: buttons, links, fields, choices, tabs, menu items and disclosures. */
const TAPPABLE = [
  'button',
  'a[href]',
  'select',
  'summary',
  'input:not([type=hidden])',
  'textarea',
  '[role=button]',
  '[role=tab]',
  '[role=menuitem]',
  '[role=menuitemradio]',
  '[role=menuitemcheckbox]',
  '[role=option]',
  '[role=radio]',
  '[role=checkbox]',
  '[role=switch]',
  '[role=treeitem] > button',
  // The chevrons beside a sideways strip are tapped too, though screen readers skip them.
  '.scroll-cue',
].join(',');

/**
 * Lists the visible controls inside `within` whose hit area is under 44 × 44 px, outside graph canvas cards. A checkbox or radio
 * inside its label counts the label's box, since tapping the label works the control; a link inside
 * a sentence is left out, since its size is the size of the text it sits in.
 */
export async function touchTargetProblems(page: Page, within = 'body'): Promise<string[]> {
  return page.evaluate(
    ({ root, selector, floor }) => {
      const scope = document.querySelector(root) ?? document.body;
      // A checkbox or radio inside its label is tapped through the label; a strip's chevron sits at the screen
      // edge, so only its part on the screen counts.
      const hitBox = (element: HTMLElement, own: DOMRect) => {
        const label = element.closest('label');
        if (label) return label.getBoundingClientRect();
        if (element.matches('.scroll-cue')) return visiblePart(own);
        return own;
      };
      const visiblePart = (box: DOMRect) => {
        const left = Math.max(box.left, 0);
        const top = Math.max(box.top, 0);
        return new DOMRect(left, top, Math.max(0, Math.min(box.right, innerWidth) - left), Math.max(0, Math.min(box.bottom, innerHeight) - top));
      };
      const problems: string[] = [];
      const describe = (element: Element) => {
        const name = element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '';
        const kind = element.getAttribute('type') ?? element.getAttribute('role') ?? '';
        return `<${element.tagName.toLowerCase()}${kind ? ` ${kind}` : ''}> "${name.slice(0, 40)}"`;
      };
      for (const element of scope.querySelectorAll<HTMLElement>(selector)) {
        const own = element.getBoundingClientRect();
        if (own.width < 1 || own.height < 1 || getComputedStyle(element).visibility === 'hidden') continue;
        // Graph canvas cards are drawn at the canvas zoom; touch users zoom the canvas, so they are not measured.
        if (element.closest('.react-flow__node')) continue;
        const inSentence = element.tagName === 'A' && element.parentElement && getComputedStyle(element).display === 'inline';
        if (inSentence) continue;
        const box = hitBox(element, own);
        if (box.width + 0.5 < floor || box.height + 0.5 < floor) {
          problems.push(`${describe(element)} is ${Math.round(box.width)} × ${Math.round(box.height)} px`);
        }
      }
      return problems;
    },
    { root: within, selector: TAPPABLE, floor: TOUCH_TARGET_PX },
  );
}
