import { afterAll, beforeAll, test } from 'bun:test';
import { chromium, expect, type Browser } from '@playwright/test';
import { adminArea } from '../scripts/helpers/admin-browser';
import { adminMockState, openAdminHarness } from './helpers/admin-api-mock';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
}, 60_000);
afterAll(async () => {
  await browser?.close();
});

test('project approval requirements default to one and zero passes through review before save', async () => {
  const state = adminMockState();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await openAdminHarness(page, state);
  const area = await adminArea(page, 'Projects access');
  const project = area.getByRole('group', { name: 'sales', exact: true });
  const required = project.getByLabel('Required independent approvals', { exact: true });
  await expect(required).toHaveValue('1');
  expect((await required.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await required.fill('0');
  await expect(project.getByText('Default is 1. Setting 0 permits promotion without review.')).toBeVisible();
  await area.getByRole('button', { name: 'Preview project access', exact: true }).click();
  const preview = state.requests.find(request => request.path === '/api/admin/policies/dry-run');
  expect(preview?.body.projects.sales.approvalsRequired).toBe(0);
  expect(state.requests.filter(request => request.method === 'PUT')).toHaveLength(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm save project access', exact: true }).click();
  const saved = state.requests.find(request => request.path === '/api/admin/projects' && request.method === 'PUT');
  expect(saved?.body.projects.sales.approvalsRequired).toBe(0);
  expect(saved?.body.dryRunId).toBe('review');
  await page.close();
});

test('the Approver role is built in and custom roles may select proposal approval', async () => {
  const page = await browser.newPage();
  await openAdminHarness(page, adminMockState());
  const roles = await adminArea(page, 'Roles');
  await expect(roles.getByRole('region', { name: 'Approver', exact: true })).toContainText('Built-in role');
  await roles.getByRole('region', { name: 'Viewer', exact: true }).getByRole('button', { name: 'Duplicate as custom role' }).click();
  const permission = page.getByRole('region', { name: 'New role', exact: true }).getByRole('checkbox', { name: 'Approve proposal', exact: true });
  expect((await permission.locator('..').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await permission.check();
  await expect(permission).toBeChecked();
  await page.close();
});
