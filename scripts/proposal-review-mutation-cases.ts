import assert from 'node:assert/strict';
import { createProposalContext } from '../src/server/projects/proposal-context';
import type { ReviewEntry, ReviewVerdict } from '../src/shared/proposals/review';
import type { promotionReadiness } from '../src/shared/proposals/promotion-readiness';
import type { createPromotions } from '../src/server/projects/proposal-promotion';
import type { requirePublicationReviews } from '../src/server/projects/proposal-review-readiness';
import type { judgePublish } from '../src/server/projects/publishing';
import type { proposalRequirements } from '../src/server/auth/proposal-access';

function entry(author: string, verdict: ReviewVerdict = 'approve', head = 'tip', id = author): ReviewEntry {
  return { id, proposal: 'proposal', author: { id: author, name: author }, head, verdict, body: '', at: '2026-12-01T00:00:00Z' };
}

function readinessCases(check: typeof promotionReadiness) {
  const proposal = { createdBy: 'alice', tip: 'tip' };
  const settings = { approvalsRequired: 1, eligibleReviewers: ['alice', 'bob', 'carol'] };
  assert.deepEqual(check(proposal, [], settings).reasons, ['approval-required']);
  assert.deepEqual(check(proposal, [entry('alice')], settings).reasons, ['approval-required', 'author-only-approval']);
  assert.deepEqual(check(proposal, [entry('bob', 'approve', 'previous')], settings).reasons, ['approval-required', 'stale-approval']);
  assert.equal(check(proposal, [entry('bob')], settings).ok, true);
  assert.equal(check(proposal, [entry('bob')], { ...settings, eligibleReviewers: [] }).ok, false);
  assert.equal(check(proposal, [entry('bob'), entry('bob', 'approve', 'tip', 'second')], { ...settings, approvalsRequired: 2 }).ok, false);
  assert.deepEqual(check(proposal, [entry('bob'), entry('carol', 'request-changes')], settings).reasons, ['changes-requested']);
  assert.equal(check(proposal, [entry('bob'), entry('carol')], { ...settings, approvalsRequired: 2 }).ok, true);
  assert.deepEqual(check(proposal, [entry('bob'), entry('carol', 'request-changes', 'previous')], settings).reasons, ['changes-requested']);
  assert.equal(check(proposal, [entry('carol', 'request-changes', 'previous'), entry('bob'), entry('carol')], settings).ok, true);
  const linked = { ...settings, approvalsRequired: 2, reviewerEmails: { bob: 'BOB@example.org', carol: 'bob@example.org' } };
  assert.equal(check(proposal, [entry('bob'), entry('carol')], linked).approvals, 1);
  const blocked = [entry('bob', 'request-changes')];
  assert.equal(check(proposal, blocked, { ...settings, approvalsRequired: 0 }).ok, true);
  assert.equal(check(proposal, blocked, { ...settings, local: true }).ok, true);
  assert.equal(check(proposal, [...blocked, entry('bob')], settings).ok, true);
  assert.equal(check(proposal, [entry('bob'), entry('bob', 'request-changes')], settings).ok, false);
}

async function queuedCases(create: typeof createPromotions) {
  const record = { id: 'proposal', projects: ['sales'], createdBy: 'alice', status: 'open', base: 'base' };
  const reviews: ReviewEntry[] = [];
  const deps = {
    store: { read: () => [record], write: () => {}, reviews: { read: () => reviews } },
    refs: { readTip: async () => 'tip', removeRef: async () => {}, changedPaths: async () => [] },
    git: { isAncestor: async () => false },
    worktrees: { baseDir: () => 'repository', defaultBranch: async () => 'main' },
    repositoryOf: () => 'repository',
    projectsIn: () => ['sales'],
    publishedCommit: () => 'base',
    checkCandidate: async () => {},
    emit: () => {},
    now: () => new Date('2026-12-01T00:00:00Z'),
    promote: async (_slug: string, _reader: unknown, move: { before: (previous: string) => Promise<void> }) => {
      await move.before('base');
      return { published: 'main', previous: 'base', commit: 'tip' };
    },
  };
  const caller = {
    reader: { owner: 'dave', view: { readableProjects: new Set(['sales']) } },
    authority: { check: () => {}, allows: () => true, reviewSettings: () => ({ approvalsRequired: 1, eligibleReviewers: ['bob'] }) },
  };
  const service = create(createProposalContext(deps as never));
  await assert.rejects(service.promote('sales', 'proposal', { expectedTip: 'tip' }, caller as never), /independent/);
  assert.equal((await service.check('sales', 'proposal', {}, caller as never)).ok, false);
  reviews.push(entry('bob'));
  assert.equal((await service.check('sales', 'proposal', {}, caller as never)).ok, true);
  reviews.push(entry('bob', 'request-changes'));
  await assert.rejects(service.promote('sales', 'proposal', { expectedTip: 'tip' }, caller as never), /changes-requested/);
}

async function publicationCases(check: typeof requirePublicationReviews) {
  const record = { id: 'first', projects: ['sales'], createdBy: 'alice', status: 'open', base: 'base' };
  let records = [record];
  let reviews: ReviewEntry[] = [];
  const ancestry = new Set(['tip:tip', 'tip:descendant']);
  const deps = {
    store: { read: () => records, reviews: { read: () => reviews } },
    refs: { readTip: async () => 'tip' },
    worktrees: { baseDir: () => 'repository' },
    git: { isAncestor: async (_directory: string, from: string, to: string) => ancestry.has(from + ':' + to) },
  };
  const reader = { owner: 'dave', view: {}, reviewSettings: () => ({ approvalsRequired: 1, eligibleReviewers: ['bob'] }) };
  const context = createProposalContext(deps as never);
  await assert.rejects(check(context, 'repository', reader as never, { previous: 'base', next: 'tip' }), /independent/);
  await assert.rejects(check(context, 'repository', reader as never, { previous: 'base', next: 'descendant' }), /independent/);
  reviews = [{ ...entry('bob'), proposal: 'first' }];
  await check(context, 'repository', reader as never, { previous: 'base', next: 'descendant' });
  records = [record, { ...record, id: 'second' }];
  await assert.rejects(check(context, 'repository', reader as never, { previous: 'base', next: 'descendant' }), /independent/);
  records = [record];
  reviews = [];
  await check(context, 'repository', reader as never, { previous: 'tip', next: 'descendant' });
  await check(context, 'repository', reader as never, { previous: 'base', next: 'unrelated' });
}

async function publicationGuardCases(judge: typeof judgePublish) {
  const deps = {
    repoOf: () => 'repository',
    reviewPublication: async (_repository: string, _reader: unknown, previous: string | null, next: string) => {
      assert.equal(previous, 'base');
      assert.equal(next, 'tip');
      throw new Error('Review gate refused');
    },
  };
  const guard = judge(deps as never, {} as never, 'sales', {} as never);
  await assert.rejects(guard('base', 'tip'), /Review gate refused/);
}

/** Runs focused semantic assertions against a candidate module, without browsers or network access. */
export async function proposalReviewCases(loaded: Record<string, unknown>) {
  if ('requirePublicationReviews' in loaded) return publicationCases(loaded.requirePublicationReviews as typeof requirePublicationReviews);
  if ('judgePublish' in loaded) return publicationGuardCases(loaded.judgePublish as typeof judgePublish);
  if ('promotionReadiness' in loaded) return readinessCases(loaded.promotionReadiness as typeof promotionReadiness);
  if ('createPromotions' in loaded) return queuedCases(loaded.createPromotions as typeof createPromotions);
  const requirements = loaded.proposalRequirements as typeof proposalRequirements;
  assert.deepEqual(requirements('verdict', { id: 'p', declaredProjects: ['sales'], repositoryProjects: ['sales', 'hr'], defaultBranch: 'main' }), [
    { action: 'approveProposal', resources: [{ type: 'project', project: 'sales' }] },
  ]);
}
