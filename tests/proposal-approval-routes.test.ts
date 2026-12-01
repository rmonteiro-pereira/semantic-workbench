import { expect, test } from 'bun:test';
import { mintCaller } from '../src/server/auth/caller';
import { buildTwinRequest } from '../src/server/auth/twin-request';
import { commitEdit, contributeToProposal, createProposal, proposalFixture, proposalsPath, workOnProposal } from './helpers/proposal-fixture';

test('HTTP and in-process promotion refuse with the same list of missing independent approvals', async () => {
  using fixture = await proposalFixture();
  const slug = fixture.projects.sales.slug;
  const alice = fixture.alice();
  const proposal = await createProposal(alice, slug, 'Approval refusal', [slug]);
  await workOnProposal(alice, slug, proposal.id);
  await commitEdit(alice, fixture.projects.sales, '# needs review\n');
  const contribution = await contributeToProposal(alice, slug, proposal.id);
  const tip = contribution.body.tip;
  const dave = fixture.dave();
  const http = await dave.call(proposalsPath(slug, proposal.id) + '/promote', 'POST', { expectedTip: tip });
  const twin = await dave.handler.boundary.operate({
    caller: mintCaller({ principal: dave.principal, origin: 'mcp' }),
    request: buildTwinRequest('proposals.promote', { params: { slug, id: proposal.id }, body: { expectedTip: tip } }),
  });
  expect(http.status).toBe(409);
  expect(twin.response.status).toBe(409);
  expect(await twin.response.json()).toEqual(http.body);
  expect(http.body).toMatchObject({ error: 'approval-required', reasons: ['approval-required'], required: 1, approvals: 0 });
  expect(http.body.message).toContain('independent');
  const approved = await fixture.bob().call(proposalsPath(slug, proposal.id) + '/verdicts', 'POST', { expectedTip: tip, body: '', verdict: 'approve' });
  expect(approved.status).toBe(201);
  const promoted = await dave.call(proposalsPath(slug, proposal.id) + '/promote', 'POST', { expectedTip: tip });
  expect(promoted.status).toBe(200);
});
