import { afterAll, beforeAll, test } from 'bun:test';
import { chromium, expect, type Browser } from '@playwright/test';
import { openProposalsHarness, proposalView, proposalsMock } from './helpers/proposals-harness';
import type { ApprovalReason } from '../src/shared/proposals/promotion-readiness';
import { REASON_TEXT } from '../src/app/proposals/proposal-wording';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
}, 60_000);
afterAll(async () => {
  await browser?.close();
});

for (const reason of ['approval-required', 'author-only-approval', 'stale-approval', 'changes-requested'] as ApprovalReason[]) {
  test(`promotion explains ${reason} before a check and cannot be submitted`, async () => {
    const view = proposalView({
      may: { contribute: false, promote: true, close: false, restore: false },
      reviewReadiness: { ok: false, reasons: [reason], approvals: 0, required: 1 },
    });
    const mock = proposalsMock({ views: [view] });
    const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
    await openProposalsHarness(page, mock);
    await page.getByRole('button', { name: /Rename the customer/ }).click();
    const promote = page.getByRole('button', { name: 'Promote proposal', exact: true });
    await expect(promote).toBeDisabled();
    await expect(promote).toHaveAccessibleDescription(`Publishing would be refused: ${REASON_TEXT[reason]}`);
    await expect(page.getByText('Independent approvals: 0 of 1 required.', { exact: true })).toBeVisible();
    await expect(page.getByRole('status').getByRole('listitem')).toContainText(REASON_TEXT[reason]);
    expect((await promote.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(mock.requests.some(request => request.path.endsWith('/promote'))).toBe(false);
    await page.close();
  });
}

test('an event on the same revision invalidates a passing check and shows the new refusal', async () => {
  const view = proposalView({
    may: { contribute: false, promote: true, close: false, restore: false },
    reviewReadiness: { ok: true, reasons: [], approvals: 1, required: 1 },
  });
  const mock = proposalsMock({ views: [view] });
  const page = await browser.newPage();
  await openProposalsHarness(page, mock);
  await page.getByRole('button', { name: /Rename the customer/ }).click();
  const promote = page.getByRole('button', { name: 'Promote proposal', exact: true });
  await expect(promote).toBeDisabled();
  await page.getByRole('button', { name: 'Check promotion', exact: true }).click();
  await expect(promote).toBeEnabled();
  view.reviewReadiness = { ok: false, reasons: ['changes-requested'], approvals: 0, required: 1 };
  await page.evaluate(() => window.dispatchEvent(new Event('proposal-event')));
  await expect(promote).toBeDisabled();
  await expect(page.getByRole('status').getByRole('listitem')).toContainText(REASON_TEXT['changes-requested']);
  await expect(page.getByText('Publishing would work now. Every project of the repository moves together.')).toHaveCount(0);
  view.reviewReadiness = { ok: true, reasons: [], approvals: 1, required: 1 };
  await page.evaluate(() => window.dispatchEvent(new Event('proposal-event')));
  await expect(page.getByText('Independent approvals: 1 of 1 required.', { exact: true })).toBeVisible();
  await expect(promote).toBeDisabled();
  await page.getByRole('button', { name: 'Check promotion', exact: true }).click();
  await expect(promote).toBeEnabled();
  await page.close();
});
