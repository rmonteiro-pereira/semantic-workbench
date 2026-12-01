import { afterAll, beforeAll, test } from 'bun:test';
import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { clippedTextProblems, sidewaysOverflowProblems } from '../scripts/helpers/clipped-text';
import { openProposalsHarness, proposalView, proposalsMock, type ProposalsMock } from './helpers/proposals-harness';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
}, 60_000);
afterAll(async () => {
  await browser?.close();
});

const anchor = 'sw1:sales/sales.ontology.yaml#ontology:Sales/concept:Customer';
const updatedAnchor = anchor.replace('Customer', 'Client');
const tip = 'a'.repeat(40);
const reviewable = () => proposalView({ createdBy: 'alice', reviewPermissions: { comment: true, verdict: true } });

async function open(mock: ProposalsMock, width = 1440, theme: 'light' | 'dark' = 'light'): Promise<Page> {
  const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: theme });
  await openProposalsHarness(page, mock);
  await page.evaluate(value => document.documentElement.setAttribute('data-theme', value), theme);
  await page
    .getByRole('region', { name: 'Proposals', exact: true })
    .getByRole('button', { name: /Rename the customer/ })
    .click();
  await expect(page.getByRole('region', { name: 'Proposal review' }).getByText('No comments or verdicts yet.')).toBeVisible();
  return page;
}

test('a reviewer comments on a changed item and gives verdicts with the revision shown', async () => {
  const mock = proposalsMock({ views: [reviewable()], reviewAnchors: [{ address: anchor, name: 'Customer', project: 'sales', state: 'changed' }] });
  const page = await open(mock);
  await page.getByLabel('Review comment', { exact: true }).fill('Explain this definition.');
  await page.getByLabel('Comment on', { exact: true }).selectOption(anchor);
  const add = page.getByRole('button', { name: 'Add comment', exact: true });
  await add.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Comment added.', { exact: true })).toBeVisible();
  await expect(page.getByText('Explain this definition.', { exact: true })).toBeVisible();
  expect(mock.requests.find(request => request.path.endsWith('/comments'))?.body).toEqual({ expectedTip: tip, body: 'Explain this definition.', anchor });
  await page.getByRole('button', { name: 'Approve proposal', exact: true }).click();
  await expect(page.getByText('Approved', { exact: true })).toBeVisible();
  expect(mock.requests.find(request => request.path.endsWith('/verdicts'))?.body).toEqual({ expectedTip: tip, body: '', verdict: 'approve' });
  await page.getByRole('button', { name: 'Request changes', exact: true }).click();
  await expect(page.getByText('Changes requested', { exact: true })).toBeVisible();
  await page.close();
});

test('a reader can comment but is never offered verdict controls', async () => {
  const mock = proposalsMock({ views: [proposalView({ reviewPermissions: { comment: true, verdict: false } })] });
  const page = await open(mock);
  await expect(page.getByRole('button', { name: 'Add comment' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Approve proposal' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Request changes' })).toHaveCount(0);
  await page.getByLabel('Review comment', { exact: true }).fill('Question from a reader.');
  await expect(page.getByRole('button', { name: 'Add comment' })).toBeEnabled();
  await page.close();
});

test('another browser’s event refreshes comments, stale verdicts and renamed anchors without reopening', async () => {
  const mock = proposalsMock({ views: [reviewable()] });
  const page = await open(mock);
  mock.reviewEntries.push({
    id: 'external',
    proposal: 'rename-customer',
    author: { id: 'alice', name: 'Alice' },
    at: '2026-12-01T00:00:00Z',
    head: 'old',
    body: 'Rename review.',
    verdict: 'approve',
    anchor,
    currentAnchor: updatedAnchor,
  });
  await page.evaluate(() => window.dispatchEvent(new Event('proposal-event')));
  await expect(page.getByText('Rename review.', { exact: true })).toBeVisible();
  await expect(page.getByText('Earlier revision. This verdict does not count for the current revision.')).toBeVisible();
  await expect(page.getByText('The proposal author’s approval does not count.')).toBeVisible();
  await expect(page.getByText(`Item: ${updatedAnchor}`)).toBeVisible();
  await expect(page.getByText(`Originally: ${anchor}`)).toBeVisible();
  await page.close();
});

for (const width of [390, 1440]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`review controls wrap text and provide touch targets at ${width} in ${theme}`, async () => {
      const mock = proposalsMock({
        views: [reviewable()],
        reviewAnchors: [{ address: anchor, name: 'Customer with a long business definition and an explicit item address', project: 'sales', state: 'changed' }],
      });
      const page = await open(mock, width, theme);
      await page.getByLabel('Comment on', { exact: true }).selectOption(anchor);
      await page.getByLabel('Review comment', { exact: true }).fill('A long explanation '.repeat(30));
      const region = page.getByRole('region', { name: 'Proposal review' });
      const targetSizes = await region
        .locator('button, select, textarea')
        .evaluateAll(elements => elements.map(element => ({ width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height })));
      for (const size of targetSizes) {
        expect(size.width).toBeGreaterThanOrEqual(44);
        expect(size.height).toBeGreaterThanOrEqual(44);
      }
      expect(await clippedTextProblems(page, '.proposal-review .proposal-actions')).toEqual([]);
      await expect(region.locator('.admin-field-choice')).toContainText(anchor);
      expect(await sidewaysOverflowProblems(page, '.proposal-review')).toEqual([]);
      await page.getByRole('button', { name: 'Add comment' }).click();
      await expect(region.getByText('Comment added.', { exact: true })).toBeVisible();
      expect(await clippedTextProblems(page, '.proposal-review .proposal-actions')).toEqual([]);
      await expect(region.locator('.admin-field-choice')).toContainText(anchor);
      expect(await sidewaysOverflowProblems(page, '.proposal-review')).toEqual([]);
      await page.close();
    });
  }
}

test('an unavailable anchor comparison leaves the thread, whole-proposal comments and verdicts usable', async () => {
  const mock = proposalsMock({ views: [reviewable()], anchorStatus: 409 });
  const page = await open(mock);
  await expect(page.getByLabel('Comment on', { exact: true })).toBeDisabled();
  await page.getByLabel('Review comment', { exact: true }).fill('Review without an item.');
  await page.getByRole('button', { name: 'Add comment', exact: true }).click();
  await expect(page.getByText('Review without an item.', { exact: true })).toBeVisible();
  expect(mock.requests.find(request => request.path.endsWith('/comments'))?.body).toEqual({ expectedTip: tip, body: 'Review without an item.' });
  await page.getByRole('button', { name: 'Approve proposal', exact: true }).click();
  await expect(page.getByText('Approved', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Request changes', exact: true }).click();
  await expect(page.getByText('Changes requested', { exact: true })).toBeVisible();
  await page.close();
});
