import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mintCaller } from '../src/server/auth/caller';
import { buildTwinRequest } from '../src/server/auth/twin-request';
import { readableEvent } from '../src/server/projects/event-access';
import { createProposal, proposalFixture, proposalsPath } from './helpers/proposal-fixture';
import { salesViewer } from './auth/working-copy-fixture';

const requestBody = (tip: string) => ({ expectedTip: tip, body: 'Please explain the grain.' });

test('readers comment, approvers give verdicts and author and head are server assigned', async () => {
  using fixture = await proposalFixture();
  const slug = fixture.projects.sales.slug;
  const proposal = await createProposal(fixture.alice(), slug, 'Discuss', [slug]);
  const path = proposalsPath(slug, proposal.id);
  const viewer = fixture.as(salesViewer());
  expect((await viewer.call(path + '/thread')).body).toEqual([]);
  const comment = await viewer.call(path + '/comments', 'POST', requestBody(proposal.tip));
  expect(comment.status).toBe(201);
  expect(comment.body).toMatchObject({ proposal: proposal.id, author: { id: viewer.principal.id }, head: proposal.tip, body: 'Please explain the grain.' });
  const denied = await viewer.call(path + '/verdicts', 'POST', { ...requestBody(proposal.tip), verdict: 'approve' });
  expect(denied.status).toBe(403);
  const verdict = await fixture.bob().call(path + '/verdicts', 'POST', { ...requestBody(proposal.tip), verdict: 'approve' });
  expect(verdict.status).toBe(201);
  expect(verdict.body.author.id).toBe(fixture.bob().principal.id);
  expect((await viewer.call(path + '/thread')).body).toHaveLength(2);
  expect((await viewer.call(path)).body.reviewPermissions).toEqual({ comment: true, verdict: false });
  expect((await fixture.bob().call(path)).body.reviewPermissions).toEqual({ comment: true, verdict: true });
  const spoof = await viewer.call(path + '/comments', 'POST', { ...requestBody(proposal.tip), author: 'someone else' });
  expect(spoof.status).toBe(400);
});

test('a verdict needs approval authority over every declared project, while missing and hidden threads match', async () => {
  using fixture = await proposalFixture();
  const { sales, people } = fixture.projects;
  const proposal = await createProposal(fixture.dave(), sales.slug, 'Both', [sales.slug, people.slug]);
  const path = proposalsPath(sales.slug, proposal.id);
  const denied = await fixture.bob().call(path + '/verdicts', 'POST', { ...requestBody(proposal.tip), verdict: 'approve' });
  expect([403, 404]).toContain(denied.status);
  expect((await fixture.bob().call(path + '/thread')).body).toEqual([]);
  const hidden = await createProposal(fixture.dave(), people.slug, 'People', [people.slug]);
  const unseen = await fixture.alice().call(proposalsPath(sales.slug, hidden.id) + '/thread');
  const missing = await fixture.alice().call(proposalsPath(sales.slug, 'missing') + '/thread');
  expect(unseen).toEqual(missing);
  expect(unseen.status).toBe(404);
});

test('stale, empty, invalid and hidden-anchor writes leave the thread unchanged', async () => {
  using fixture = await proposalFixture();
  const slug = fixture.projects.sales.slug;
  const proposal = await createProposal(fixture.alice(), slug, 'Input', [slug]);
  const path = proposalsPath(slug, proposal.id);
  const alice = fixture.alice();
  expect((await alice.call(path + '/comments', 'POST', { expectedTip: 'old', body: 'Review' })).status).toBe(409);
  expect((await alice.call(path + '/comments', 'POST', { expectedTip: proposal.tip, body: ' ' })).status).toBe(400);
  expect((await fixture.bob().call(path + '/verdicts', 'POST', { ...requestBody(proposal.tip), verdict: 'skip' })).status).toBe(400);
  expect((await fixture.bob().call(path + '/verdicts', 'POST', requestBody(proposal.tip))).status).toBe(400);
  const anchor = `sw1:${slug}/private/hidden.yaml#ontology:Sales/concept:Customer`;
  expect((await alice.call(path + '/comments', 'POST', { ...requestBody(proposal.tip), anchor })).status).toBe(404);
  expect((await alice.call(path + '/thread')).body).toEqual([]);
});

test('review events reach other readers, exclude hidden proposals and never contain comment text', async () => {
  using fixture = await proposalFixture();
  const slug = fixture.projects.sales.slug;
  const proposal = await createProposal(fixture.alice(), slug, 'Events', [slug]);
  const path = proposalsPath(slug, proposal.id);
  const bob = fixture.bob();
  const written = await bob.call(path + '/verdicts', 'POST', { ...requestBody(proposal.tip), verdict: 'request-changes' });
  const events = fixture.ws.events.replay(0)!.filter(event => event.event === 'proposal' && (event.data as { kind: string }).kind === 'reviewed');
  expect(events).toHaveLength(1);
  expect(events[0].data).toMatchObject({ id: proposal.id, review: { entry: written.body.id, author: bob.principal.id, verdict: 'request-changes' } });
  expect(JSON.stringify(events)).not.toContain('Please explain');
  const alice = fixture.alice();
  expect(readableEvent(events[0], { scope: fixture.access.forRequest(alice.principal), owner: alice.principal.id })).not.toBeNull();
  const carol = fixture.carol();
  expect(readableEvent(events[0], { scope: fixture.access.forRequest(carol.principal), owner: carol.principal.id })).toBeNull();
  const auditDirectory = join(fixture.ws.layout.state, 'audit');
  const raw = readdirSync(auditDirectory)
    .filter(name => name.endsWith('.jsonl'))
    .map(name => readFileSync(join(auditDirectory, name), 'utf8'))
    .join('');
  const record = raw
    .trim()
    .split('\n')
    .map(line => JSON.parse(line))
    .find(entry => entry.proposal?.review === written.body.id);
  expect(record.proposal.verdict).toBe('request-changes');
  expect(record.principal.id).toBe(bob.principal.id);
  expect(raw).not.toContain('Please explain');
});

test('review routes have in-process twins and enforce connection consent before writes', async () => {
  using fixture = await proposalFixture();
  const slug = fixture.projects.sales.slug;
  const proposal = await createProposal(fixture.alice(), slug, 'Twin', [slug]);
  const bob = fixture.bob();
  const body = { ...requestBody(proposal.tip), verdict: 'approve' };
  const request = () => buildTwinRequest('proposals.verdict', { params: { slug, id: proposal.id }, body });
  const denied = await bob.handler.boundary.operate({ caller: mintCaller({ principal: bob.principal, origin: 'mcp', scope: ['read'] }), request: request() });
  expect(denied.response.status).toBe(403);
  const allowed = await bob.handler.boundary.operate({ caller: mintCaller({ principal: bob.principal, origin: 'mcp', scope: ['read', 'localWrite'] }), request: request() });
  expect(allowed.response.status).toBe(201);
  const response = await allowed.response.json();
  expect(response.verdict).toBe('approve');
  const thread = await bob.handler.boundary.operate({
    caller: mintCaller({ principal: bob.principal, origin: 'mcp' }),
    request: buildTwinRequest('proposals.thread', { params: { slug, id: proposal.id } }),
  });
  expect((await thread.response.json()).map((entry: { id: string }) => entry.id)).toEqual([response.id]);
});

test('a damaged proposal hides its thread exactly like its detail from an approver', async () => {
  using fixture = await proposalFixture();
  const slug = fixture.projects.sales.slug;
  const proposal = await createProposal(fixture.alice(), slug, 'Damaged review', [slug]);
  const path = proposalsPath(slug, proposal.id);
  const bob = fixture.bob();
  expect((await bob.call(path + '/comments', 'POST', requestBody(proposal.tip))).status).toBe(201);
  await fixture.ws.proposals.context.deps.refs.removeRef(fixture.repository, proposal.id, proposal.tip);
  const detail = await bob.call(path);
  const thread = await bob.call(path + '/thread');
  const missing = await bob.call(proposalsPath(slug, 'missing') + '/thread');
  expect(detail.status).toBe(404);
  expect(thread).toEqual(missing);
  expect(thread.status).toBe(404);
});
