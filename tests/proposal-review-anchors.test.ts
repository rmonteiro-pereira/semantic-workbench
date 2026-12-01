import { expect, test } from 'bun:test';
import { contributeToProposal, createProposal, filePath, proposalFixture, proposalsPath, workOnProposal } from './helpers/proposal-fixture';
import type { DeclaredMigration } from '../src/shared/core/address-migration';

async function saveRevision(caller: ReturnType<Awaited<ReturnType<typeof proposalFixture>>['alice']>, slug: string, path: string, source: string, migrations: DeclaredMigration[] = []) {
  const current = await caller.call(filePath(slug, path));
  const saved = await caller.call(filePath(slug, path), 'PUT', { baseHash: current.body.hash, source, declaredMigrations: migrations });
  expect(saved.status, JSON.stringify(saved.body)).toBe(200);
  expect((await caller.call(`/api/projects/${slug}/git/stage`, 'POST', { all: true })).status).toBe(200);
  expect((await caller.call(`/api/projects/${slug}/git/commit`, 'POST', { message: 'Reviewable definition' })).status).toBe(200);
}

test('a comment stays attached through a recorded item rename on the proposal head', async () => {
  using fixture = await proposalFixture();
  const { sales } = fixture.projects;
  const alice = fixture.alice();
  const proposal = await createProposal(alice, sales.slug, 'Anchors', [sales.slug]);
  await workOnProposal(alice, sales.slug, proposal.id);
  const initial = await alice.call(filePath(sales.slug, sales.file));
  await saveRevision(alice, sales.slug, sales.file, initial.body.source.replace('Customer of Sales.', 'Customer grain and definition.'));
  const contribution = await contributeToProposal(alice, sales.slug, proposal.id);
  const path = proposalsPath(sales.slug, proposal.id);
  const choices = await fixture.bob().call(path + '/review-anchors');
  expect(choices.status).toBe(200);
  const anchor = choices.body.find((item: { name: string }) => item.name === 'Customer').address as string;
  const comment = await fixture.bob().call(path + '/comments', 'POST', { expectedTip: contribution.body.tip, body: 'Clarify this concept.', anchor });
  expect(comment.status).toBe(201);
  const renamed = anchor.replace('concept:Customer', 'concept:Client');
  const current = await alice.call(filePath(sales.slug, sales.file));
  await saveRevision(alice, sales.slug, sales.file, current.body.source.replace('concept: Customer', 'concept: Client'), [{ kind: 'item', from: anchor, to: renamed }]);
  expect((await contributeToProposal(alice, sales.slug, proposal.id)).status).toBe(200);
  const thread = await fixture.bob().call(path + '/thread');
  expect(thread.body[0]).toMatchObject({ id: comment.body.id, anchor, currentAnchor: renamed });
  expect((await fixture.bob().call(path + '/review-anchors')).body).toContainEqual(expect.objectContaining({ address: renamed, previousAddress: anchor, name: 'Client' }));
  const movedPath = 'nested/client.ontology.yaml';
  expect((await alice.call(`/api/projects/${sales.slug}/move`, 'POST', { path: sales.file, toProject: sales.slug, toPath: movedPath })).status).toBe(200);
  expect((await alice.call(`/api/projects/${sales.slug}/git/stage`, 'POST', { all: true })).status).toBe(200);
  expect((await alice.call(`/api/projects/${sales.slug}/git/commit`, 'POST', { message: 'Move the reviewed definition' })).status).toBe(200);
  expect((await contributeToProposal(alice, sales.slug, proposal.id)).status).toBe(200);
  const moved = await fixture.bob().call(path + '/thread');
  expect(moved.body[0]).toMatchObject({ anchor, currentAnchor: renamed.replace(sales.file, movedPath) });
});

test('anchors must name a changed readable item and choices omit unrelated items', async () => {
  using fixture = await proposalFixture();
  const { sales } = fixture.projects;
  const alice = fixture.alice();
  const proposal = await createProposal(alice, sales.slug, 'Changed items', [sales.slug]);
  await workOnProposal(alice, sales.slug, proposal.id);
  const current = await alice.call(filePath(sales.slug, sales.file));
  await saveRevision(alice, sales.slug, sales.file, current.body.source.replace('Customer of Sales.', 'Changed description.'));
  const contribution = await contributeToProposal(alice, sales.slug, proposal.id);
  const path = proposalsPath(sales.slug, proposal.id);
  const choices = (await fixture.bob().call(path + '/review-anchors')).body;
  expect(choices.map((item: { name: string }) => item.name)).toContain('Customer');
  expect(choices.map((item: { name: string }) => item.name)).not.toContain('Order');
  const unchanged = `sw1:${sales.slug}/${sales.file}#ontology:Sales/concept:Order`;
  expect((await fixture.bob().call(path + '/comments', 'POST', { expectedTip: contribution.body.tip, body: 'Unchanged', anchor: unchanged })).status).toBe(400);
});
