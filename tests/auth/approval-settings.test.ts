import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { validateAccessDocument } from '../../src/server/auth/access-config';
import { approvalSettingsChanges } from '../../src/server/auth/change-summary';
import { adminFixture } from './admin-api.test';

async function saveRequirement(fixture: Awaited<ReturnType<typeof adminFixture>>, required: number) {
  const projects = fixture.repository.load().projects;
  projects.projects['sales-metrics'].approvalsRequired = required;
  const preview = await fixture.request('/api/admin/policies/dry-run', 'POST', projects);
  expect(preview.status).toBe(200);
  const reviewed = await preview.json();
  const saved = await fixture.request('/api/admin/projects', 'PUT', { ...projects, baseVersion: await fixture.repository.version(), dryRunId: reviewed.dryRunId });
  expect(saved.status).toBe(200);
  return (await saved.json()).version as string;
}

test('approval counts reject negative, fractional, string and null values', async () => {
  using fixture = await adminFixture();
  for (const value of [-1, 0.5, '1', null]) {
    const projects = structuredClone(fixture.repository.load().projects);
    projects.projects['sales-metrics'].approvalsRequired = value as number;
    expect(() => validateAccessDocument('projectsFile', projects)).toThrow();
  }
});

test('only an Admin changes required approvals through a reviewed save and every change is audited', async () => {
  using fixture = await adminFixture();
  const before = fixture.repository.load();
  fixture.identify('bob');
  expect((await fixture.request('/api/admin/projects')).status).toBe(403);
  fixture.identify('dave');
  const first = await saveRequirement(fixture, 0);
  expect(fixture.repository.load().projects.projects['sales-metrics'].approvalsRequired).toBe(0);
  expect(approvalSettingsChanges(before, fixture.repository.load())).toEqual([{ project: 'sales-metrics', previous: 1, required: 0 }]);
  const second = await saveRequirement(fixture, 2);
  expect(fixture.access.snapshot().config.projects.projects['sales-metrics'].approvalsRequired).toBe(2);
  const directory = join(fixture.root, 'state/audit');
  const records = readdirSync(directory)
    .filter(name => name.endsWith('.jsonl'))
    .flatMap(name => readFileSync(join(directory, name), 'utf8').trim().split('\n'))
    .map(line => JSON.parse(line));
  const changes = records.filter(entry => entry.action === 'adminChange' && entry.approvalSettings);
  expect(changes.map(entry => ({ version: entry.version, change: entry.approvalSettings[0] }))).toEqual([
    { version: first, change: { project: 'sales-metrics', previous: 1, required: 0 } },
    { version: second, change: { project: 'sales-metrics', previous: 0, required: 2 } },
  ]);
});
