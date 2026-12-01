import type { ReviewEntry } from './review';

/** Missing review requirements, shared by the service, HTTP refusals and interface. */
export type ApprovalReason = 'approval-required' | 'author-only-approval' | 'stale-approval' | 'changes-requested';

/** Current project settings and the reviewers whose authority still applies. */
export type ReviewSettings = { approvalsRequired: number; eligibleReviewers: readonly string[]; reviewerEmails?: Readonly<Record<string, string>>; local?: boolean };

/** The counting verdicts and the requirements still missing for one proposal head. */
export type PromotionReadiness = { ok: boolean; reasons: ApprovalReason[]; approvals: number; required: number };

/** Keeps unresolved objections across heads and counts current approvals once per eligible non-author. */
export function promotionReadiness(proposal: { createdBy: string; createdByVerifiedEmail?: string; tip: string }, verdicts: readonly ReviewEntry[], settings: ReviewSettings): PromotionReadiness {
  const required = settings.local ? 0 : settings.approvalsRequired;
  if (required === 0) return { ok: true, reasons: [], approvals: 0, required };
  const eligible = new Set(settings.eligibleReviewers);
  const isAuthor = (entry: ReviewEntry) => {
    if (entry.author.id === proposal.createdBy) return true;
    const email = settings.reviewerEmails?.[entry.author.id];
    return Boolean(email && proposal.createdByVerifiedEmail && email.toLowerCase() === proposal.createdByVerifiedEmail.toLowerCase());
  };
  const current = new Map<string, ReviewEntry>();
  for (const entry of verdicts) {
    if (!entry.verdict || isAuthor(entry) || !eligible.has(entry.author.id)) continue;
    const email = settings.reviewerEmails?.[entry.author.id];
    const person = email ? `email:${email.toLowerCase()}` : `principal:${entry.author.id}`;
    current.set(person, entry);
  }
  const counting = [...current.values()];
  const approvals = counting.filter(entry => entry.verdict === 'approve' && entry.head === proposal.tip).length;
  const reasons: ApprovalReason[] = [];
  if (counting.some(entry => entry.verdict === 'request-changes')) reasons.push('changes-requested');
  if (approvals < required) {
    reasons.push('approval-required');
    if (approvals === 0 && verdicts.some(entry => entry.verdict === 'approve' && entry.head === proposal.tip && isAuthor(entry))) reasons.push('author-only-approval');
    if (verdicts.some(entry => entry.verdict === 'approve' && entry.head !== proposal.tip && !isAuthor(entry) && eligible.has(entry.author.id))) reasons.push('stale-approval');
  }
  return { ok: reasons.length === 0, reasons, approvals, required };
}
