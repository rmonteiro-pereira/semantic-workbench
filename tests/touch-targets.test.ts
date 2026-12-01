// The touch-target check skips only cards inside a zoomed graph canvas; any other small control fails.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { chromium, type Browser } from '@playwright/test';
import { touchTargetProblems } from '../scripts/helpers/touch-targets';

let browser: Browser | undefined;

beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
});

test('a toolbar button under 44 px fails while a card button inside the canvas is skipped', async () => {
  const page = await browser!.newPage({ viewport: { width: 390, height: 844 } });
  await page.setContent(`
    <div class="full-graph-tools"><button style="width:30px;height:30px" aria-label="Zoom out">-</button></div>
    <div class="react-flow"><div class="react-flow__viewport"><div class="react-flow__node">
      <button style="width:20px;height:20px" aria-label="Walk here">Walk</button>
    </div></div></div>
    <button style="width:44px;height:44px" aria-label="Full screen">F</button>`);
  expect(await touchTargetProblems(page)).toEqual(['<button> "Zoom out" is 30 × 30 px']);
  await page.close();
});
