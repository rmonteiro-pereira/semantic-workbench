/** Review decisions are tied to the exact proposal revision the reviewer saw. */
export type ReviewVerdict = 'approve' | 'request-changes';

/** One immutable contribution to a proposal's review thread. */
export type ReviewEntry = {
  id: string;
  proposal: string;
  author: { id: string; name: string };
  at: string;
  head: string;
  body: string;
  anchor?: string;
  verdict?: ReviewVerdict;
};

/** Whether the principal has the project authority required to give a verdict. */
export function mayGiveVerdict(principal: { allows: boolean }, proposal: { status: string }): boolean {
  return principal.allows && proposal.status === 'open';
}

/** One changed item offered as an optional comment anchor. */
export type ReviewAnchor = { address: string; previousAddress?: string; name: string; project: string; state: 'added' | 'changed' | 'removed' };

/** A stored entry with its anchor resolved on the proposal's current revision. */
export type ReviewThreadEntry = ReviewEntry & { currentAnchor?: string; anchorMissing?: boolean };
