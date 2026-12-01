import { expect, spyOn, test } from 'bun:test';
import { join } from 'node:path';
import { createAuditLog } from '../src/server/auth/audit';
import { createHandler } from '../src/server/handler';
import { createProposalReviewStore } from '../src/server/projects/proposal-review-store';
import { allowEveryRemote } from './helpers/remote-credentials-fixture';
import { apiRequest, ORIGIN } from './auth/working-copy-fixture';
import { createProposal, proposalFixture, proposalsPath } from './helpers/proposal-fixture';

test.each([false, true])('a failed audit append retains recoverable facts with the review, including the previous verdict (restart=%s)', async restart => {
  using fixture = await proposalFixture();
  const slug = fixture.projects.sales.slug;
  const proposal = await createProposal(fixture.alice(), slug, 'Recover review audit', [slug]);
  const bob = fixture.bob();
  let audit = createAuditLog({ dir: join(fixture.root, 'review-audit') });
  let unavailable = false;
  const handler = () =>
    createHandler(fixture.ws, {
      mode: 'server',
      publicOrigin: ORIGIN,
      access: fixture.access,
      principal: () => bob.principal,
      remoteCredentials: allowEveryRemote(),
      audit: {
        ...audit,
        append: input => {
          if (unavailable && input.proposal?.review) throw new Error('audit unavailable');
          return audit.append(input);
        },
      },
    });
  const path = proposalsPath(slug, proposal.id);
  const review = (verdict: string) => apiRequest(path + '/verdicts', 'POST', { expectedTip: proposal.tip, body: 'Private review text.', verdict });
  const first = await handler()(review('request-changes'));
  expect(first.status).toBe(201);
  unavailable = true;
  const second = await handler()(review('approve'));
  expect(second.status).toBe(201);
  const replacement = await second.json();
  const reloaded = createProposalReviewStore(fixture.ws.layout);
  const pending = reloaded.pendingAudit(fixture.repository);
  expect(pending).toHaveLength(1);
  expect(pending[0]).toMatchObject({
    principal: { id: bob.principal.id },
    proposal: { proposal: proposal.id, review: replacement.id, verdict: 'approve', previousVerdict: 'request-changes', commits: [proposal.tip] },
  });
  expect(JSON.stringify(pending)).not.toContain('Private review text.');
  expect(reloaded.read(fixture.repository).find(entry => entry.id === replacement.id)?.verdict).toBe('approve');
  unavailable = false;
  if (restart) fixture.ws.proposals.context.deps.store.reviews = reloaded;
  audit = createAuditLog({ dir: join(fixture.root, 'review-audit') });
  expect((await handler()(apiRequest(path + '/thread'))).status).toBe(200);
  expect(reloaded.pendingAudit(fixture.repository)).toEqual([]);
  const records = audit.recent(10, entry => entry.proposal?.review === replacement.id);
  expect(records).toHaveLength(1);
  expect(records[0].proposal?.previousVerdict).toBe('request-changes');
  const recovery = spyOn(fixture.ws.proposals.context.deps.store.reviews, 'recoverAudit');
  try {
    expect((await handler()(apiRequest(path + '/thread'))).status).toBe(200);
    expect(recovery).not.toHaveBeenCalled();
  } finally {
    recovery.mockRestore();
  }
});

test('recovery acknowledges an already durable review audit without appending it twice', async () => {
  using fixture = await proposalFixture();
  const store = createProposalReviewStore(fixture.ws.layout);
  const audit = createAuditLog({ dir: join(fixture.root, 'review-audit') });
  const entry = { id: 'immutable-entry', proposal: 'review', author: { id: 'bob', name: 'Bob' }, at: '2026-12-01', head: 'tip', body: 'Comment text.' };
  const intent = {
    requestId: 'request',
    principal: { id: 'bob', kind: 'person' },
    action: 'read',
    resource: { type: 'project', project: fixture.projects.sales.slug },
    decision: 'allow' as const,
    rules: [],
    outcome: 'ok' as const,
    proposal: { proposal: 'review', projects: [fixture.projects.sales.slug], commits: ['tip'], review: entry.id },
  };
  store.append('historical', { ...entry, id: 'historical-entry' });
  expect(store.pendingRepositories()).toEqual([]);
  store.append(fixture.repository, entry, intent);
  expect(store.pendingRepositories()).toEqual([fixture.repository]);
  audit.append(intent);
  const restarted = createProposalReviewStore(fixture.ws.layout);
  expect(restarted.pendingRepositories()).toEqual([fixture.repository]);
  restarted.recoverAudit(fixture.repository, audit);
  expect(restarted.pendingRepositories()).toEqual([]);
  expect(createProposalReviewStore(fixture.ws.layout).pendingRepositories()).toEqual([]);
  expect(audit.recent(10, record => record.proposal?.review === entry.id)).toHaveLength(1);
  expect(store.pendingAudit(fixture.repository)).toEqual([]);
  expect(store.read(fixture.repository)).toEqual([entry]);
});
