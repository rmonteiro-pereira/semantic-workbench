import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { createProposalReviewStore } from '../src/server/projects/proposal-review-store';
import { createProposalReviews } from '../src/server/projects/proposal-review';
import type { ProposalCaller } from '../src/server/projects/proposal-context';
import { LOCAL_READER } from '../src/server/projects/reader';
import { dataLayout } from '../src/server/projects/paths';
import { mayGiveVerdict } from '../src/shared/proposals/review';
import { createProposal, proposalFixture } from './helpers/proposal-fixture';
import { tempDataDir } from './helpers/temp-data-dir';

const caller = (allowed: boolean): ProposalCaller => ({
  reader: LOCAL_READER,
  authority: {
    allows: () => allowed,
    check: () => {
      if (!allowed) throw new Error('Policy refusal');
    },
    files: () => {},
    checkout: () => {},
  },
});

test('review storage survives reload, isolates repositories and refuses unknown formats and paths', () => {
  const directory = tempDataDir();
  try {
    const layout = dataLayout(directory.root);
    const store = createProposalReviewStore(layout);
    expect(store.read('repo')).toEqual([]);
    const entry = { id: 'entry', proposal: 'one', author: { id: 'bob', name: 'Bob' }, at: '2026-12-01', head: 'abc', body: 'Please explain.' };
    store.append('repo', entry);
    expect(createProposalReviewStore(layout).read('repo')).toEqual([entry]);
    expect(store.read('other')).toEqual([]);
    expect(() => store.read('../outside')).toThrow();
    const path = join(layout.proposals, 'reviews/repo.json');
    writeFileSync(path, '{"formatVersion":2,"entries":[]}');
    expect(() => store.read('repo')).toThrow();
    expect(readFileSync(path, 'utf8')).toContain('"formatVersion":2');
  } finally {
    directory.cleanup();
  }
});

test('verdicts require authority and an open proposal', () => {
  expect(mayGiveVerdict({ allows: false }, { status: 'open' })).toBe(false);
  expect(mayGiveVerdict({ allows: true }, { status: 'closed' })).toBe(false);
  expect(mayGiveVerdict({ allows: true }, { status: 'open' })).toBe(true);
});

test('queued comments and verdicts retain the head, return audit identifiers and emit review events', async () => {
  using fixture = await proposalFixture();
  const slug = fixture.projects.sales.slug;
  const proposal = await createProposal(fixture.alice(), slug, 'Review', [slug]);
  const reviews = createProposalReviews(fixture.ws.proposals.context);
  const request = { expectedTip: proposal.tip, body: 'Explain the definition.' };
  const comment = await reviews.addReview(slug, proposal.id, request, caller(false));
  expect(comment.result.head).toBe(proposal.tip);
  expect(comment.audit).toMatchObject({ proposal: proposal.id, commits: [proposal.tip], review: comment.result.id });
  await expect(reviews.addReview(slug, proposal.id, { ...request, verdict: 'approve' }, caller(false))).rejects.toThrow('Policy refusal');
  const verdict = await reviews.addReview(slug, proposal.id, { ...request, verdict: 'request-changes' }, caller(true));
  expect(verdict.audit.verdict).toBe('request-changes');
  expect(await reviews.thread(slug, proposal.id, caller(false))).toHaveLength(2);
  await expect(reviews.addReview(slug, proposal.id, { ...request, expectedTip: 'old' }, caller(true))).rejects.toThrow('changed');
  expect(fixture.ws.events.replay(0)!.filter(event => event.event === 'proposal' && (event.data as { kind: string }).kind === 'reviewed')).toHaveLength(2);
});
