import { expect, test } from 'bun:test';
import { proposalRequirements } from '../src/server/auth/proposal-access';
import { proposalReviewSettings } from '../src/server/auth/proposal-review-policy';
import type { ProposalCaller } from '../src/server/projects/proposal-context';
import { person, boundaryReader } from './auth/access-fixture';
import { commitEdit, contributeToProposal, createProposal, proposalFixture, workOnProposal } from './helpers/proposal-fixture';
import { gitOutput } from './auth/working-copy-fixture';

type Fixture = Awaited<ReturnType<typeof proposalFixture>>;

function callerFor(fixture: Fixture, person: ReturnType<Fixture['bob']>): ProposalCaller {
  function allows(operation: Parameters<ProposalCaller['authority']['check']>[0], facts: Parameters<ProposalCaller['authority']['check']>[1]) {
    return proposalRequirements(operation, facts).every(requirement => requirement.resources.every(resource => fixture.access.authorize(person.principal, requirement.action, resource).allow));
  }
  return {
    reader: boundaryReader(fixture.access.view(person.principal), person.principal.id),
    authority: {
      allows,
      check(operation, facts) {
        if (!allows(operation, facts)) throw new Error('Policy refusal');
      },
      files: () => {},
      checkout: () => {},
      reviewSettings: (projects, reviewers) => proposalReviewSettings(fixture.access, fixture.ws.state.users().users, projects, reviewers),
    },
  };
}

async function contributed(fixture: Fixture) {
  const alice = fixture.alice();
  const sales = fixture.projects.sales;
  const proposal = await createProposal(alice, sales.slug, 'Independent review', [sales.slug]);
  await workOnProposal(alice, sales.slug, proposal.id);
  await commitEdit(alice, sales, '# proposal revision\n');
  const result = await contributeToProposal(alice, sales.slug, proposal.id);
  expect(result.status).toBe(200);
  return { alice, slug: sales.slug, id: proposal.id, tip: result.body.tip as string };
}

async function approve(fixture: Fixture, proposal: Awaited<ReturnType<typeof contributed>>) {
  return fixture.ws.proposals.addReview(proposal.slug, proposal.id, { expectedTip: proposal.tip, body: '', verdict: 'approve' }, callerFor(fixture, fixture.bob()));
}

test('server promotion refuses absent and author approvals, then accepts an independent current verdict', async () => {
  using fixture = await proposalFixture(options => {
    options.config.grants.push({
      id: 'alice-approval',
      roleId: 'approver',
      member: { kind: 'email', email: 'alice@example.org' },
      scope: { kind: 'workspace' },
      addedBy: 'bootstrap',
      addedAt: '2026-12-01T00:00:00Z',
    });
  });
  const proposal = await contributed(fixture);
  const service = fixture.ws.proposals;
  const promoter = callerFor(fixture, fixture.dave());
  expect((await service.check(proposal.slug, proposal.id, {}, promoter)).reasons).toContain('approval-required');
  await expect(service.promote(proposal.slug, proposal.id, { expectedTip: proposal.tip }, promoter)).rejects.toThrow('independent');
  await service.addReview(proposal.slug, proposal.id, { expectedTip: proposal.tip, body: '', verdict: 'approve' }, callerFor(fixture, proposal.alice));
  expect((await service.check(proposal.slug, proposal.id, {}, promoter)).reasons).toContain('author-only-approval');
  const approved = await approve(fixture, proposal);
  expect(approved.result.head).toBe(proposal.tip);
  const promoted = await service.promote(proposal.slug, proposal.id, { expectedTip: proposal.tip }, promoter);
  expect(promoted.result.commit).toBe(proposal.tip);
});

test('a contribution between preview and queued move invalidates the reviewed head and moves nothing', async () => {
  using fixture = await proposalFixture();
  const proposal = await contributed(fixture);
  await approve(fixture, proposal);
  const service = fixture.ws.proposals;
  const promoter = callerFor(fixture, fixture.dave());
  expect((await service.check(proposal.slug, proposal.id, {}, promoter)).ok).toBe(true);
  const directory = fixture.ws.worktrees.baseDir(fixture.repository);
  const before = gitOutput(directory, ['rev-parse', 'refs/heads/main']).text;
  const original = service.context.deps.promote;
  service.context.deps.promote = async (slug, reader, move) => {
    await commitEdit(proposal.alice, fixture.projects.sales, '# concurrent contribution\n');
    expect((await contributeToProposal(proposal.alice, proposal.slug, proposal.id)).status).toBe(200);
    return original(slug, reader, move);
  };
  await expect(service.promote(proposal.slug, proposal.id, { expectedTip: proposal.tip }, promoter)).rejects.toThrow('changed');
  expect(gitOutput(directory, ['rev-parse', 'refs/heads/main']).text).toBe(before);
  expect((await service.check(proposal.slug, proposal.id, {}, promoter)).reasons).toContain('stale-approval');
});

test('a request-changes arriving after preview is checked inside the queued move', async () => {
  using fixture = await proposalFixture();
  const proposal = await contributed(fixture);
  await approve(fixture, proposal);
  const service = fixture.ws.proposals;
  const promoter = callerFor(fixture, fixture.dave());
  expect((await service.check(proposal.slug, proposal.id, {}, promoter)).ok).toBe(true);
  const original = service.context.deps.promote;
  service.context.deps.promote = async (slug, reader, move) => {
    await service.addReview(slug, proposal.id, { expectedTip: proposal.tip, body: 'Revise the definition.', verdict: 'request-changes' }, callerFor(fixture, fixture.bob()));
    return original(slug, reader, move);
  };
  await expect(service.promote(proposal.slug, proposal.id, { expectedTip: proposal.tip }, promoter)).rejects.toThrow('changes-requested');
});

test('project defaults, disabled requirements, mixed projects and revoked reviewers use current policy', async () => {
  using fixture = await proposalFixture();
  const bob = fixture.bob();
  const projects = [fixture.projects.sales.slug, fixture.projects.billing.slug];
  const users = fixture.ws.state.users().users;
  expect(proposalReviewSettings(fixture.access, users, projects, [bob.principal.id])).toEqual({
    approvalsRequired: 1,
    eligibleReviewers: [bob.principal.id],
    reviewerEmails: { [bob.principal.id]: bob.principal.verifiedEmail! },
  });
  const snapshot = fixture.access.snapshot();
  snapshot.config.projects.projects[projects[0]].approvalsRequired = 0;
  snapshot.config.projects.projects[projects[1]].approvalsRequired = 2;
  fixture.access.reload(snapshot.config);
  expect(proposalReviewSettings(fixture.access, users, projects, [bob.principal.id]).approvalsRequired).toBe(2);
  snapshot.config.projects.projects[projects[1]].approvalsRequired = 0;
  snapshot.config.grants = [];
  fixture.access.reload(snapshot.config);
  expect(proposalReviewSettings(fixture.access, users, projects, [bob.principal.id])).toEqual({
    approvalsRequired: 0,
    eligibleReviewers: [],
    reviewerEmails: { [bob.principal.id]: bob.principal.verifiedEmail! },
  });
});

test('an Admin can explicitly disable the gate for a project and promotion succeeds without verdicts', async () => {
  using fixture = await proposalFixture(options => {
    for (const project of Object.values(options.config.projects.projects)) project.approvalsRequired = 0;
  });
  const proposal = await contributed(fixture);
  const promoter = callerFor(fixture, fixture.dave());
  const promoted = await fixture.ws.proposals.promote(proposal.slug, proposal.id, { expectedTip: proposal.tip }, promoter);
  expect(promoted.result.commit).toBe(proposal.tip);
});

test('proposal creation records a verified author address and excludes another identity using it', async () => {
  using fixture = await proposalFixture(options => {
    options.config.grants.push({
      id: 'same-address-approval',
      roleId: 'approver',
      member: { kind: 'email', email: 'alice@example.org' },
      scope: { kind: 'workspace' },
      addedBy: 'bootstrap',
      addedAt: '2026-12-01T00:00:00Z',
    });
  });
  const proposal = await contributed(fixture);
  const record = fixture.ws.proposals.context.deps.store.read(fixture.repository).find(record => record.id === proposal.id)!;
  expect(record.createdByVerifiedEmail).toBe(proposal.alice.principal.verifiedEmail!);
  const alias = fixture.as({ ...person('bob'), verifiedEmail: proposal.alice.principal.verifiedEmail!.toUpperCase() });
  await fixture.ws.proposals.addReview(proposal.slug, proposal.id, { expectedTip: proposal.tip, body: '', verdict: 'approve' }, callerFor(fixture, alias));
  const readiness = await fixture.ws.proposals.check(proposal.slug, proposal.id, {}, callerFor(fixture, fixture.dave()));
  expect(readiness.reasons).toContain('author-only-approval');
  expect(readiness.ok).toBe(false);
});
