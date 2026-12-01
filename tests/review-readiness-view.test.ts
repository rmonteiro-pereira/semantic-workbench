import { expect, test } from 'bun:test';
import { commitEdit, contributeToProposal, createProposal, proposalFixture, proposalsPath, workOnProposal } from './helpers/proposal-fixture';

test('proposal detail exposes the same current approval decision as the promotion check', async () => {
  using fixture = await proposalFixture();
  const sales = fixture.projects.sales;
  const alice = fixture.alice();
  const proposal = await createProposal(alice, sales.slug, 'Readiness', [sales.slug]);
  await workOnProposal(alice, sales.slug, proposal.id);
  await commitEdit(alice, sales, '# first revision\n');
  const contribution = await contributeToProposal(alice, sales.slug, proposal.id);
  const tip = contribution.body.tip;
  const path = proposalsPath(sales.slug, proposal.id);
  const dave = fixture.dave();
  const readiness = async () => (await dave.call(path)).body.reviewReadiness;
  expect(await readiness()).toEqual({ ok: false, reasons: ['approval-required'], approvals: 0, required: 1 });
  const bob = fixture.bob();
  expect((await bob.call(path + '/verdicts', 'POST', { expectedTip: tip, body: '', verdict: 'approve' })).status).toBe(201);
  expect(await readiness()).toEqual({ ok: true, reasons: [], approvals: 1, required: 1 });
  expect((await bob.call(path + '/verdicts', 'POST', { expectedTip: tip, body: 'Clarify.', verdict: 'request-changes' })).status).toBe(201);
  const blocked = await readiness();
  expect(blocked).toEqual({ ok: false, reasons: ['changes-requested', 'approval-required'], approvals: 0, required: 1 });
  expect((await dave.call(path + '/promotion-check?expectedTip=' + tip)).body.reasons).toEqual(blocked.reasons);
});
