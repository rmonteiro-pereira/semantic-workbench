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
const NOT_ACTION_LOOKS = new Map<string, string>();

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
