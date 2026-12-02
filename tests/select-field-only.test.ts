// Every dropdown in the app is the shared Select (or SelectField, which labels it), so they all look and work the same.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { Glob } from 'bun';

/** The only file that may write a native select element. */
const SHARED_SELECT = 'src/app/components/SelectField.tsx';

test('no screen writes its own native select', () => {
  const own: string[] = [];
  for (const file of new Glob('src/app/**/*.tsx').scanSync('.')) {
    if (file === SHARED_SELECT) continue;
    const count = readFileSync(file, 'utf8').match(/<select[\s>]/g)?.length ?? 0;
    if (count) own.push(`${file}: ${count}`);
  }
  expect(own).toEqual([]);
});
