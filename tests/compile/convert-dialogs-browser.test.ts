/**
 * Verifies the workbench's conversion dialogs in a browser: Escape cannot dismiss a conversion while its
 * save is in flight, and a finished conversion reports the file it saved even after the selection moved.
 * Also checks that a finished conversion reopens only the file still in the editor, and never over unsaved text.
 */
import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect as expectPage } from '@playwright/test';
import { reopenConverted } from '../../src/app/compile/use-convert';
import { sha256Hex } from '../../src/shared/tessera/digest';
import { checkUnit } from '../../src/server/tessera/compile-service';
import type { UnitSource } from '../../src/server/tessera/unit-source';
import { ONTOLOGY_TEXT } from '../helpers/tessera-repository';

/** Bundles the harness in a child process: inside the test runner the bundler cannot resolve the shared Tessera modules. */
function harnessScript(): string {
  const outdir = mkdtempSync(join(tmpdir(), 'convert-dialogs-'));
  try {
    const built = Bun.spawnSync([process.execPath, 'tests/harness/build-harness.ts', 'tests/harness/convert-dialogs-harness.tsx', outdir]);
    if (built.exitCode !== 0) throw new Error(built.stderr.toString());
    return readFileSync(join(outdir, 'convert-dialogs-harness.js'), 'utf8');
  } finally {
    rmSync(outdir, { recursive: true, force: true });
  }
}

const encoder = new TextEncoder();
const billing = readFileSync('public/examples/billing/billing.mapping.yaml', 'utf8');
const ontologyPath = 'retail.ontology.yaml';

async function standardSetup() {
  const unit: UnitSource = { read: async () => ({ files: [{ path: ontologyPath, bytes: encoder.encode(ONTOLOGY_TEXT) }], label: { kind: 'working-copy', unpublished: true } }) };
  const check = await checkUnit(unit, { source: 'working' });
  return { kind: 'standard', target: { path: ontologyPath, source: ONTOLOGY_TEXT, hash: sha256Hex(encoder.encode(ONTOLOGY_TEXT)) }, check };
}

const cases = [
  { name: 'the base conversion', title: 'Convert billing.mapping.yaml to the Ossie 0.3.0 draft', confirm: 'I have reviewed every change.', convert: 'Convert to Ossie 0.3.0 draft' },
  { name: 'the standard conversion', title: `Convert ${ontologyPath} to standard Ossie`, confirm: 'I have reviewed what is dropped and what changes.', convert: 'Convert to standard' },
];

test('each conversion dialog ignores Escape during the save and reports the file it saved after the selection moved', async () => {
  const script = harnessScript();
  const setups = [{ kind: 'base', target: { path: 'billing.mapping.yaml', source: billing, hash: 'a'.repeat(64) } }, await standardSetup()];
  const browser = await chromium.launch();
  try {
    for (const [index, dialogCase] of cases.entries()) {
      const page = await browser.newPage();
      await page.setContent('<div id="root"></div>');
      await page.evaluate(setup => Object.assign(window, { setup }), setups[index]);
      await page.addScriptTag({ content: script });
      const dialog = page.getByRole('dialog', { name: dialogCase.title });
      await page.getByLabel(dialogCase.confirm).check();
      await page.evaluate(() => (window as unknown as { moveSelection: () => void }).moveSelection());
      await page.getByRole('button', { name: dialogCase.convert }).click();
      await expectPage(page.getByRole('button', { name: 'Converting' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expectPage(dialog).toBeVisible();
      await expectPage(page.getByLabel('Closed')).toHaveText('0');
      await page.evaluate(() => (window as unknown as { finishSave: () => void }).finishSave());
      await expectPage(page.getByLabel('Converted')).toHaveText(`billing/${setups[index].target.path}`);
      await page.keyboard.press('Escape');
      await expectPage(page.getByLabel('Closed')).toHaveText('1');
      await page.close();
    }
  } finally {
    await browser.close();
  }
}, 90_000);

test('a finished conversion reopens the converted file only while it is in the editor and holds no unsaved text', async () => {
  const converted = { project: 'billing', path: 'billing.mapping.yaml', source: 'converted' };
  const other = { project: 'billing', path: 'billing.semantic.yaml', source: 'other' };
  const clean = () => false;
  let active = { project: converted.project, path: converted.path };
  let finishRefresh: (docs: (typeof converted)[]) => void = () => {};
  const opened: string[] = [];
  const open = (doc: typeof converted) => {
    opened.push(doc.path);
  };
  const pending = reopenConverted(converted, { refresh: () => new Promise<(typeof converted)[]>(resolve => (finishRefresh = resolve)), active: () => active, unsaved: clean, open });
  active = { project: other.project, path: other.path };
  finishRefresh([converted, other]);
  await pending;
  expect(opened).toEqual([]);
  const stillOpen = () => ({ project: converted.project, path: converted.path });
  await reopenConverted(converted, { refresh: async () => [converted, other], active: stillOpen, unsaved: () => true, open });
  expect(opened).toEqual([]);
  await reopenConverted(converted, { refresh: async () => [converted, other], active: stillOpen, unsaved: clean, open });
  expect(opened).toEqual(['billing.mapping.yaml']);
});
