import { expect, test } from 'bun:test';
import { createAccessControl } from '../../src/server/auth/authorize';
import { proposalRequirements } from '../../src/server/auth/proposal-access';
import { validateCustomRole } from '../../src/server/auth/role-compiler';
import { accessFixture, person } from './access-fixture';
import type { Action } from '../../src/shared/auth/actions';

const facts = { id: 'review', declaredProjects: ['sales-metrics'], repositoryProjects: ['sales-metrics', 'hr-people'], defaultBranch: 'main' };

test('approval is a distinct project action on every declared project', () => {
  expect(proposalRequirements('verdict', facts)).toEqual([{ action: 'approveProposal', resources: [{ type: 'project', project: 'sales-metrics' }] }]);
});

test('built-in roles separate approval from edit, commit and promotion', () => {
  for (const roleId of ['viewer', 'editor', 'approver', 'steward', 'admin']) {
    const options = accessFixture();
    options.config.grants = [{ id: 'review-grant', roleId, member: { kind: 'email', email: 'erin@example.org' }, scope: { kind: 'workspace' }, addedBy: 'bootstrap', addedAt: '2026-12-01T00:00:00Z' }];
    const access = createAccessControl(options);
    const principal = access.principalFor(person('erin'));
    const resource = { type: 'project' as const, project: 'sales-metrics' };
    expect(access.authorize(principal, 'approveProposal', resource).allow).toBe(['approver', 'steward', 'admin'].includes(roleId));
    expect(access.authorize(principal, 'read', resource).allow).toBe(true);
    if (roleId !== 'approver') continue;
    for (const action of ['edit', 'stage', 'commit', 'branch', 'publish', 'push'] as Action[]) {
      expect(access.authorize(principal, action, resource).allow).toBe(false);
    }
    expect(access.authorize(principal, 'approveProposal', { type: 'project', project: 'hr-people' }).allow).toBe(true);
  }
});

test('custom roles may include approval and cannot replace the built-in approver', () => {
  const role = { id: 'r_approval', name: 'Approval', description: '', permissions: [{ actions: ['read', 'approveProposal'] as Action[] }] };
  expect(() => validateCustomRole(role)).not.toThrow();
  expect(() => validateCustomRole({ ...role, id: 'approver' })).toThrow();
});

test('approval grants remain scoped and do not reveal restricted files', () => {
  const options = accessFixture();
  options.config.grants = [
    {
      id: 'scoped-review',
      roleId: 'approver',
      member: { kind: 'email', email: 'erin@example.org' },
      scope: { kind: 'projects', projects: ['sales-contracts'] },
      addedBy: 'bootstrap',
      addedAt: '2026-12-01T00:00:00Z',
    },
  ];
  const access = createAccessControl(options);
  const principal = access.principalFor(person('erin'));
  expect(access.authorize(principal, 'approveProposal', { type: 'project', project: 'sales-contracts' }).allow).toBe(true);
  expect(access.authorize(principal, 'approveProposal', { type: 'project', project: 'hr-people' }).allow).toBe(false);
  expect(access.authorize(principal, 'read', { type: 'file', project: 'sales-contracts', path: 'finance/secret.odcs.yaml' }).allow).toBe(false);
});
