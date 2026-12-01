import { expect, test } from 'bun:test';
import { gitOutput } from './auth/working-copy-fixture';
import { commitEdit, contributeToProposal, createProposal, proposalFixture, proposalsPath, workOnProposal } from './helpers/proposal-fixture';

for (const descendant of [false, true]) {
  test(`ordinary Publish checks newly included proposal tips (${descendant ? 'descendant' : 'exact tip'}) without moving the published ref on refusal`, async () => {
    using fixture = await proposalFixture();
    const dave = fixture.dave();
    const { sales } = fixture.projects;
    const proposal = await createProposal(dave, sales.slug, 'Publish with review', [sales.slug]);
    await workOnProposal(dave, sales.slug, proposal.id);
    await commitEdit(dave, sales, '# proposed revision\n');
    const contribution = await contributeToProposal(dave, sales.slug, proposal.id);
    const tip = contribution.body.tip;
    if (descendant) await commitEdit(dave, sales, '# later descendant\n');
    const directory = fixture.ws.worktrees.baseDir(fixture.repository);
    const before = gitOutput(directory, ['rev-parse', 'refs/heads/main']).text;
    const publish = () => dave.call(`/api/projects/${sales.slug}/git/publish`, 'POST', {});
    const refused = await publish();
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ error: 'approval-required', reasons: ['approval-required'], approvals: 0, required: 1 });
    expect(gitOutput(directory, ['rev-parse', 'refs/heads/main']).text).toBe(before);
    const path = proposalsPath(sales.slug, proposal.id);
    const bob = fixture.bob();
    expect((await bob.call(path + '/verdicts', 'POST', { expectedTip: tip, body: '', verdict: 'request-changes' })).status).toBe(201);
    expect((await publish()).body.reasons).toContain('changes-requested');
    expect(gitOutput(directory, ['rev-parse', 'refs/heads/main']).text).toBe(before);
    expect((await bob.call(path + '/verdicts', 'POST', { expectedTip: tip, body: '', verdict: 'approve' })).status).toBe(201);
    const published = await publish();
    expect(published.status).toBe(200);
    expect(published.body.commit).not.toBe(before);
  });
}

test('ordinary Publish checks every newly included proposal and ignores already published tips', async () => {
  using fixture = await proposalFixture();
  const dave = fixture.dave();
  const { sales } = fixture.projects;
  const first = await createProposal(dave, sales.slug, 'First review', [sales.slug]);
  await workOnProposal(dave, sales.slug, first.id);
  await commitEdit(dave, sales, '# first revision\n');
  const firstContribution = await contributeToProposal(dave, sales.slug, first.id);
  const second = await createProposal(dave, sales.slug, 'Second review', [sales.slug]);
  const refs = fixture.ws.proposals.context.deps.refs;
  expect(await refs.moveRef(fixture.repository, second.id, second.tip, firstContribution.body.tip)).toBe(true);
  const approve = (id: string) => fixture.bob().call(proposalsPath(sales.slug, id) + '/verdicts', 'POST', { expectedTip: firstContribution.body.tip, body: '', verdict: 'approve' });
  expect((await approve(first.id)).status).toBe(201);
  const directory = fixture.ws.worktrees.baseDir(fixture.repository);
  const before = gitOutput(directory, ['rev-parse', 'refs/heads/main']).text;
  const publish = () => dave.call(`/api/projects/${sales.slug}/git/publish`, 'POST', {});
  expect((await publish()).status).toBe(409);
  expect(gitOutput(directory, ['rev-parse', 'refs/heads/main']).text).toBe(before);
  expect((await approve(second.id)).status).toBe(201);
  expect((await publish()).status).toBe(200);
  await commitEdit(dave, sales, '# after publication\n');
  expect((await publish()).status).toBe(200);
});
