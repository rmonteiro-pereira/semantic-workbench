import { expect, test } from 'bun:test';
import { createAccessControl } from '../src/server/auth/authorize';
import { proposalReviewSettings } from '../src/server/auth/proposal-review-policy';
import { proposalFixture } from './helpers/proposal-fixture';

test('recorded membership expires at the configured lifetime without inventing freshness for legacy users', async () => {
  using fixture = await proposalFixture();
  const dave = fixture.dave();
  const user = fixture.ws.state.users().users.find(user => user.id === dave.principal.id)!;
  const projects = [fixture.projects.sales.slug];
  const now = Date.parse('2026-12-01T12:00:00Z');
  const policy = (groupsRefreshedAt: string | undefined, membershipLifetimeHours = 2) =>
    proposalReviewSettings(fixture.access, [{ ...user, groupsRefreshedAt }], projects, { ids: [user.id], now, membershipLifetimeHours });
  expect(policy('2026-12-01T10:00:00Z').eligibleReviewers).toEqual([user.id]);
  expect(policy('2026-12-01T09:59:59Z').eligibleReviewers).toEqual([]);
  expect(policy('2026-12-01T09:59:59Z', 3).eligibleReviewers).toEqual([user.id]);
  expect(policy('2026-12-01T12:00:01Z').eligibleReviewers).toEqual([]);
  expect(policy('invalid').eligibleReviewers).toEqual([]);
  expect(policy(undefined).eligibleReviewers).toEqual([user.id]);
});

test('the user registry preserves supplied membership refresh time but does not use sign-in time for it', async () => {
  using fixture = await proposalFixture();
  const principal = fixture.bob().principal;
  const refreshed = '2026-12-01T10:00:00Z';
  const stored = fixture.ws.state.recordUser({ ...principal, groupsRefreshedAt: refreshed }, '2026-12-01T12:00:00Z');
  expect(stored.groupsRefreshedAt).toBe(refreshed);
  const cached = { ...principal, groups: ['cached-group'], groupsResolved: 'failed' as const };
  const legacy = fixture.ws.state.recordUser(cached, '2026-12-01T12:30:00Z');
  expect(legacy.groupsRefreshedAt).toBe(refreshed);
  expect(legacy.groups).toEqual(stored.groups);
  expect(legacy.groupsResolved).toBe(stored.groupsResolved);
  const older = fixture.ws.state.recordUser({ ...cached, groupsRefreshedAt: '2026-12-01T09:00:00Z' }, '2026-12-01T12:40:00Z');
  expect(older.groupsRefreshedAt).toBe(refreshed);
  expect(older.groups).toEqual(stored.groups);
  const newer = fixture.ws.state.recordUser({ ...cached, groupsRefreshedAt: '2026-12-01T11:00:00Z' }, '2026-12-01T12:50:00Z');
  expect(newer.groupsRefreshedAt).toBe('2026-12-01T11:00:00Z');
  expect(newer.groups).toEqual(cached.groups);
});

test('expired group evidence removes group authority while direct grants still count', async () => {
  using fixture = await proposalFixture();
  const dave = fixture.dave().principal;
  const user = fixture.ws.state.users().users.find(user => user.id === dave.id)!;
  const projects = [fixture.projects.sales.slug];
  const now = Date.parse('2026-12-01T12:00:00Z');
  const stale = { ...user, groupsRefreshedAt: '2026-12-01T09:00:00Z' };
  const reviewers = { ids: [user.id], now, membershipLifetimeHours: 2 };
  expect(proposalReviewSettings(fixture.access, [stale], projects, reviewers).eligibleReviewers).toEqual([]);
  const options = fixture.access.snapshot();
  options.config.grants.push({
    id: 'direct-reviewer',
    roleId: 'approver',
    member: { kind: 'email', email: user.verifiedEmail! },
    scope: { kind: 'workspace' },
    addedBy: 'bootstrap',
    addedAt: '2026-12-01T00:00:00Z',
  });
  const direct = createAccessControl({ ...options, knownProjects: () => projects });
  expect(proposalReviewSettings(direct, [stale], projects, reviewers).eligibleReviewers).toEqual([user.id]);
  expect(proposalReviewSettings(direct, [{ ...stale, groups: [], groupsResolved: 'failed' }], projects, reviewers).eligibleReviewers).toEqual([user.id]);
});
