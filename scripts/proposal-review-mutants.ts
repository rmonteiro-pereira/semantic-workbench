/** Targeted faults in independent approval counting and the queued promotion gate. */
export const proposalReviewMutants: [string, string, string, string][] = [
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', 'settings.local ? 0 : settings.approvalsRequired', 'settings.approvalsRequired'],
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', 'if (required === 0)', 'if (false)'],
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', "entry.verdict === 'approve' && entry.head === proposal.tip", "entry.verdict === 'approve'"],
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', 'if (!entry.verdict ||', 'if (entry.head !== proposal.tip || !entry.verdict ||'],
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', 'if (entry.author.id === proposal.createdBy) return true;', 'if (false) return true;'],
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', '!eligible.has(entry.author.id)', 'false'],
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', 'current.set(entry.author.id, entry)', 'current.set(entry.id, entry)'],
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', "entry.verdict === 'approve').length", "entry.verdict === 'request-changes').length"],
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', "if (counting.some(entry => entry.verdict === 'request-changes'))", 'if (false)'],
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', 'if (approvals < required)', 'if (approvals <= required)'],
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', 'if (approvals < required)', 'if (false)'],
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', "reasons.push('author-only-approval')", 'void 0'],
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', "reasons.push('stale-approval')", 'void 0'],
  ['proposal-review-readiness', 'src/shared/proposals/promotion-readiness.ts', 'ok: reasons.length === 0', 'ok: true'],
  ['proposal-review-promotion', 'src/server/projects/proposal-promotion.ts', 'if (!review.ok) throw new ProposalApprovalError(review);', 'void review;'],
  [
    'proposal-review-authority',
    'src/server/auth/proposal-access.ts',
    "if (operation === 'verdict') return [{ action: 'approveProposal', resources: declared }];",
    "if (operation === 'verdict') return [{ action: 'read', resources: declared }];",
  ],
];
