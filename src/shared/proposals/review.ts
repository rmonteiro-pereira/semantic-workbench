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
