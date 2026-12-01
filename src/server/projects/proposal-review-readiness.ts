import type { Reader } from './reader';
import { ProposalApprovalError } from './errors';
import { promotionReadiness } from '../../shared/proposals/promotion-readiness';
import type { ProposalRecord } from '../../shared/proposals/proposal';
import type { ProposalCaller, ProposalContext } from './proposal-context';

/** Applies current review authority and project settings to one captured proposal revision. */
export function proposalReviewReadiness(
  context: ProposalContext,
  caller: { reader: Reader; authority: Pick<ProposalCaller['authority'], 'reviewSettings'> },
  target: { repository: string; record: ProposalRecord; tip: string },
) {
  const { repository, record, tip } = target;
  const verdicts = context.deps.store.reviews.read(repository).filter(entry => entry.proposal === record.id && entry.verdict);
  const reviewers = [...new Set(verdicts.map(entry => entry.author.id))];
  const settings = (caller.authority.reviewSettings ?? (caller.reader.view ? caller.reader.reviewSettings : undefined))?.(record.projects, reviewers) ?? {
    approvalsRequired: 1,
    eligibleReviewers: [],
  };
  return promotionReadiness({ createdBy: record.createdBy, createdByVerifiedEmail: record.createdByVerifiedEmail, tip }, verdicts, { ...settings, local: !caller.reader.view });
}

/** Refuses newly published proposal history unless every included open tip is ready. */
export async function requirePublicationReviews(context: ProposalContext, repository: string, reader: Reader, move: { previous: string | null; next: string }) {
  if (!reader.view) return;
  const { deps } = context;
  const { previous, next } = move;
  const directory = deps.worktrees.baseDir(repository);
  for (const record of deps.store.read(repository)) {
    if (record.status !== 'open') continue;
    const tip = await deps.refs.readTip(repository, record.id);
    if (!tip || tip === record.base) continue;
    if (previous && (await deps.git.isAncestor(directory, tip, previous))) continue;
    const newlyIncluded = await deps.git.isAncestor(directory, tip, next);
    if (!newlyIncluded) continue;
    const caller = { reader, authority: { reviewSettings: reader.reviewSettings } };
    const readiness = proposalReviewReadiness(context, caller, { repository, record, tip });
    if (!readiness.ok) throw new ProposalApprovalError(readiness);
  }
}
