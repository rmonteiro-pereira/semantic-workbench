// Fails when a control on any screen of the capture tour, in light or dark, is under 44 × 44 px at phone width, or when
// an area shows more than one primary button. Usage: bun scripts/controls-check.ts [REPORT_DIR]
// With REPORT_DIR it also writes a per-screen count there and does not fail, for surveys.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { appUrl } from './helpers/base-url';
import { routeApi, startIsolatedApi } from './helpers/isolated-api';
import { captureScreens } from './helpers/all-tours';
import { showScreen } from './helpers/screen-tour';
import { touchTargetProblems } from './helpers/touch-targets';
import { primaryButtonProblems } from './helpers/button-hierarchy';

const PHONE: [number, number] = [390, 844];
const reportDir = process.argv[2];

type ScreenResult = { screen: string; small: string[]; primaries: string[]; error?: string };

/** Shows every tour screen at phone width and measures it. */
async function measureScreens(): Promise<ScreenResult[]> {
  const api = await startIsolatedApi();
  const browser = await chromium.launch();
  const results: ScreenResult[] = [];
  try {
    for (const id of ['ubl', 'commerce', 'mall']) await api.ws.loadExample(id);
    const screens = captureScreens({ ontology: 'ubl.ontology.yaml', contract: 'commerce.odcs.yaml', metricsModel: 'mall.semantic.yaml', mapping: 'commerce.mapping.yaml' });
    // The touch rule holds in both themes, so the tour runs once in each.
    for (const theme of ['light', 'dark'] as const) {
      const page = await browser.newPage({ viewport: { width: PHONE[0], height: PHONE[1] }, colorScheme: theme });
      await routeApi(page, api);
      await page.goto(appUrl());
      await page.waitForTimeout(1200);
      for (const screen of screens) {
        const name = `${screen.name} (${theme})`;
        try {
          await showScreen(page, screen);
          const within = screen.dialog ?? 'body';
          results.push({ screen: name, small: await touchTargetProblems(page, within), primaries: await primaryButtonProblems(page, within) });
        } catch (error) {
          results.push({ screen: name, small: [], primaries: [], error: error instanceof Error ? error.message.split('\n')[0] : String(error) });
        }
      }
      await page.close();
    }
  } finally {
    await browser.close();
    await api.stop();
  }
  return results;
}

/** Writes the per-screen counts as JSON and as a Markdown table. */
function writeReport(directory: string, results: ScreenResult[]) {
  mkdirSync(directory, { recursive: true });
  const row = (result: ScreenResult) =>
    result.error ? `| ${result.screen} | not reached: ${result.error.replaceAll('|', '/')} | |` : `| ${result.screen} | ${result.small.length} | ${result.primaries.length} |`;
  const small = results.reduce((sum, result) => sum + result.small.length, 0);
  const primaries = results.reduce((sum, result) => sum + result.primaries.length, 0);
  const table = results.map(row).join('\n');
  writeFileSync(`${directory}/controls-${PHONE[0]}.json`, JSON.stringify(results, null, 2));
  writeFileSync(
    `${directory}/controls-${PHONE[0]}.md`,
    `# Controls at ${PHONE[0]} px\n\n${small} controls under 44 px and ${primaries} areas with more than one primary button, on ${results.length} screens.\n\n| Screen | Under 44 px | Areas with two primaries |\n| --- | --- | --- |\n${table}\n`,
  );
}

const results = await measureScreens();
if (reportDir) {
  writeReport(reportDir, results);
} else {
  const problems = results.flatMap(result => [
    ...(result.error ? [`${result.screen}: not reached: ${result.error}`] : []),
    ...[...result.small, ...result.primaries].map(problem => `${result.screen}: ${problem}`),
  ]);
  if (problems.length) {
    console.error(problems.join('\n'));
    throw new Error(`${problems.length} control problems at ${PHONE[0]} px`);
  }
  console.log(`Every control on ${results.length} screens is at least 44 px at ${PHONE[0]} px, with one primary button per area.`);
}
