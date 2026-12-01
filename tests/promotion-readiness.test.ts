import { expect, test } from 'bun:test';
import { promotionReadiness, type ReviewSettings } from '../src/shared/proposals/promotion-readiness';
import type { ReviewEntry, ReviewVerdict } from '../src/shared/proposals/review';

const proposal = { createdBy: 'alice', tip: 'current' };
const settings: ReviewSettings = { approvalsRequired: 1, eligibleReviewers: ['alice', 'bob', 'carol'] };
const verdict = (author: string, decision: ReviewVerdict = 'approve', head = 'current'): ReviewEntry => ({
  id: `${author}-${decision}-${head}`,
  proposal: 'review',
  author: { id: author, name: author },
  head,
  verdict: decision,
  body: '',
  at: '2026-12-01T00:00:00Z',
});

test('promotion needs an independent approval on the current revision', () => {
  expect(promotionReadiness(proposal, [], settings).reasons).toEqual(['approval-required']);
  expect(promotionReadiness(proposal, [verdict('alice')], settings).reasons).toEqual(['approval-required', 'author-only-approval']);
  expect(promotionReadiness(proposal, [verdict('bob', 'approve', 'previous')], settings).reasons).toEqual(['approval-required', 'stale-approval']);
  expect(promotionReadiness(proposal, [verdict('bob')], settings)).toEqual({ ok: true, reasons: [], approvals: 1, required: 1 });
});

test('only the latest verdict of each independent reviewer counts, without counting comments', () => {
  expect(promotionReadiness(proposal, [verdict('bob'), verdict('bob')], { ...settings, approvalsRequired: 2 }).ok).toBe(false);
  expect(promotionReadiness(proposal, [verdict('bob'), verdict('carol', 'request-changes')], settings).reasons).toEqual(['changes-requested']);
  const blocked = [verdict('bob'), verdict('carol', 'request-changes')];
  expect(promotionReadiness(proposal, [...blocked, verdict('carol')], settings).ok).toBe(true);
  expect(promotionReadiness(proposal, [verdict('bob'), verdict('bob', 'request-changes')], settings).ok).toBe(false);
  expect(promotionReadiness(proposal, [verdict('alice', 'request-changes'), verdict('bob')], settings).ok).toBe(true);
  expect(promotionReadiness(proposal, [verdict('bob'), { ...verdict('bob'), verdict: undefined }], settings).ok).toBe(true);
  expect(promotionReadiness(proposal, [verdict('bob'), verdict('carol')], { ...settings, approvalsRequired: 2 }).approvals).toBe(2);
});

test('local mode and an explicitly disabled review gate preserve publication', () => {
  const blocked = [verdict('bob', 'request-changes')];
  expect(promotionReadiness(proposal, blocked, { ...settings, approvalsRequired: 0 }).ok).toBe(true);
  expect(promotionReadiness(proposal, blocked, { ...settings, local: true }).required).toBe(0);
});

test('revoked authority and approvals on older revisions never count', () => {
  expect(promotionReadiness(proposal, [verdict('bob')], { ...settings, eligibleReviewers: [] }).ok).toBe(false);
  expect(promotionReadiness(proposal, [verdict('bob'), verdict('carol', 'request-changes', 'previous')], settings).ok).toBe(false);
  expect(promotionReadiness({ ...proposal, tip: 'next' }, [verdict('bob')], settings).ok).toBe(false);
});

test('an author approval does not describe a shortfall when independent approvals exist', () => {
  const readiness = promotionReadiness(proposal, [verdict('alice'), verdict('bob')], { ...settings, approvalsRequired: 2 });
  expect(readiness).toEqual({ ok: false, reasons: ['approval-required'], approvals: 1, required: 2 });
});

test('an objection persists across contributions until the same reviewer approves', () => {
  const objection = verdict('carol', 'request-changes', 'previous');
  const currentApproval = verdict('bob');
  expect(promotionReadiness(proposal, [objection, currentApproval], settings).reasons).toEqual(['changes-requested']);
  expect(promotionReadiness(proposal, [objection, currentApproval, verdict('carol')], settings).ok).toBe(true);
  expect(promotionReadiness({ ...proposal, tip: 'next' }, [objection, currentApproval, verdict('carol')], settings).reasons).toEqual(['approval-required', 'stale-approval']);
  expect(promotionReadiness(proposal, [objection, { ...verdict('carol'), verdict: undefined }, currentApproval], settings).ok).toBe(false);
});

test('a second account with the author’s verified address cannot supply independent approval', () => {
  const authored = { ...proposal, createdByVerifiedEmail: 'ALICE@example.org' };
  const linked = { ...settings, reviewerEmails: { bob: 'alice@EXAMPLE.org', carol: 'carol@example.org' } };
  expect(promotionReadiness(authored, [verdict('bob')], linked).reasons).toEqual(['approval-required', 'author-only-approval']);
  expect(promotionReadiness(authored, [verdict('bob'), verdict('carol')], linked).approvals).toBe(1);
  expect(promotionReadiness(authored, [verdict('bob', 'request-changes'), verdict('carol')], linked).ok).toBe(true);
  expect(promotionReadiness(proposal, [verdict('bob')], linked).ok).toBe(true);
  expect(promotionReadiness(authored, [verdict('bob')], settings).ok).toBe(true);
});

test('eligible accounts sharing a verified address supply one person’s latest verdict', () => {
  const linked = { ...settings, approvalsRequired: 2, reviewerEmails: { bob: 'BOB@example.org', carol: 'bob@EXAMPLE.org' } };
  expect(promotionReadiness(proposal, [verdict('bob'), verdict('carol')], linked)).toEqual({ ok: false, reasons: ['approval-required'], approvals: 1, required: 2 });
  expect(promotionReadiness(proposal, [verdict('bob'), verdict('carol', 'request-changes')], linked).reasons).toContain('changes-requested');
  expect(promotionReadiness(proposal, [verdict('bob', 'request-changes'), verdict('carol')], linked).reasons).toEqual(['approval-required']);
  expect(promotionReadiness(proposal, [verdict('bob'), verdict('carol')], { ...settings, approvalsRequired: 2 }).ok).toBe(true);
});
