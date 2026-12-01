// Every button looks like one of the app's button kinds; a screen's own button class sets layout only.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { Glob } from 'bun';

/** The kinds that may paint a button: primary, secondary (the plain button), destructive, and a link inside text. */
const BUTTON_KINDS = new Set(['primary', 'danger', 'destructive', 'link']);

/**
 * Button classes that are not actions in the hierarchy but rows, tree items or toggles, so they keep
 * their own look. Each entry says why; the list is reviewed in the hierarchy task.
 */
const NOT_ACTION_LOOKS = new Map<string, string>([
  ['nav', 'Workspace navigation rows show the active view.'],
  ['sidebar-row', 'Utility navigation shares the sidebar row treatment.'],
  ['workspace-scrim', 'The drawer backdrop covers the workspace and dismisses the drawer.'],
  ['document', 'File tree rows show selection and whether the file is valid.'],
  ['project-toggle', 'Project tree rows show whether their files are expanded.'],
  ['grouping-trigger', 'The graph grouping picker shows its current mode.'],
  ['grouping-item', 'Graph option rows show the checked choice.'],
  ['proposal-row', 'A proposal row selects a record to read.'],
  ['scm-file', 'A changed-file row selects a diff to read.'],
  ['scm-commit-row', 'A history row selects a commit to read.'],
  ['commit-file', 'A commit dialog row selects the file shown in the diff.'],
  ['kpi-badge', 'The metric count is a status badge on the graph node.'],
  ['walk-button', 'An in-node control changes the neighborhood center.'],
  ['expand-button', 'An in-node control expands or collapses neighbors.'],
  ['lineage-card-title', 'The card title selects the asset on the canvas.'],
  ['lineage-row', 'Column rows select path endpoints and show path membership.'],
  ['lineage-more-button', 'The disclosure opens a canvas card’s list of columns.'],
  ['lineage-finding', 'The alert marker represents a finding on the graph node.'],
  ['lineage-walk-target', 'An in-node control changes the lineage center.'],
  ['area-show-all', 'A text disclosure inside an area card lists the rest of its entities.'],
  ['inspector-close', 'The icon-only close control of the inspector panel.'],
  ['odcs-link', 'Field and foreign-key references inside contract tables read as links and key chips in the text.'],
  ['odcs-lineage-link', 'An icon link inside a table row opens the lineage view.'],
  ['suggestions-count', 'A status chip counting suggestions that opens them.'],
  ['git-banner-dismiss', 'The banner dismiss control is an icon inside the warning banner.'],
  ['fk', 'A foreign-key reference shows as a key chip inside a contract table.'],
  ['settings-action', 'Settings panel rows are a menu of settings; a destructive one keeps its red tile.'],
  ['settings-action-destructive', 'The Clear workspace row of the settings menu, red as on main.'],
]);

/** A state such as selected, current or hover may change a button's look without being a new kind. */
const STATE = /\[aria-(current|pressed|selected|expanded)|:(hover|focus|focus-visible|active|disabled)|\.is-|\.active|\.selected|\.chosen/;
const PAINT = /(?:^|[;{])\s*(color|background|background-color|border|border-color)\s*:/;

function files(pattern: string): string[] {
  return [...new Glob(pattern).scanSync('.')];
}

/** The class names written on `<button>` elements in the app. */
function buttonClasses(): Set<string> {
  const classes = new Set<string>();
  for (const file of files('src/app/**/*.tsx')) {
    for (const match of readFileSync(file, 'utf8').matchAll(/<button[^>]*?className="([^"]+)"/gs)) {
      for (const name of match[1].split(/\s+/)) classes.add(name);
    }
  }
  return classes;
}

/** CSS selectors whose last part names a screen's own button class and that set a colour, fill or border. */
function paintedByScreenClasses(): string[] {
  const classes = buttonClasses();
  const found: string[] = [];
  for (const file of files('src/app/**/*.css')) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!PAINT.test(`{${rule[2]}`)) continue;
      for (const selector of rule[1].split(',').map(part => part.trim())) {
        const last = selector.split(/[\s>+~]+/).at(-1) ?? '';
        if (STATE.test(last)) continue;
        const own = [...last.matchAll(/\.([\w-]+)/g)].map(match => match[1]).filter(name => classes.has(name) && !BUTTON_KINDS.has(name) && !NOT_ACTION_LOOKS.has(name));
        if (own.length) found.push(`${file}: ${selector}`);
      }
    }
  }
  return found;
}

test('no screen class paints its own button look', () => {
  expect(paintedByScreenClasses()).toEqual([]);
});
