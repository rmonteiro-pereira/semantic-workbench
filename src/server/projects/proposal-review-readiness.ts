import { promotionReadiness } from '../../shared/proposals/promotion-readiness';
import type { ProposalRecord } from '../../shared/proposals/proposal';
import type { ProposalCaller, ProposalContext } from './proposal-context';

/** Applies current review authority and project settings to one captured proposal revision. */
export function proposalReviewReadiness(context: ProposalContext, caller: ProposalCaller, target: { repository: string; record: ProposalRecord; tip: string }) {
  const { repository, record, tip } = target;
  const verdicts = context.deps.store.reviews.read(repository).filter(entry => entry.proposal === record.id && entry.verdict);
  const reviewers = [...new Set(verdicts.map(entry => entry.author.id))];
  const settings = caller.authority.reviewSettings?.(record.projects, reviewers) ?? { approvalsRequired: 1, eligibleReviewers: [] };
  return promotionReadiness({ createdBy: record.createdBy, createdByVerifiedEmail: record.createdByVerifiedEmail, tip }, verdicts, { ...settings, local: !caller.reader.view });
}
