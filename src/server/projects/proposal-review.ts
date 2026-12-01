import { readRepositoryRefs, summarizeProposal } from './proposal-views';
import { proposalReviewAnchors, resolvedReviewThread } from './proposal-review-anchors';
import { randomUUID } from 'node:crypto';
import { parseAddress } from '../../shared/core/item-address';
import { mayGiveVerdict, type ReviewEntry } from '../../shared/proposals/review';
import { BadRequestError, HiddenResourceError, ProposalRefusalError } from './errors';
import type { ProposalRecord } from '../../shared/proposals/proposal';
import type { ProposalCaller, ProposalContext } from './proposal-context';

/** Untrusted input for a comment or verdict on the revision shown to the reviewer. */
export type ReviewRequest = { expectedTip: unknown; body: unknown; anchor?: unknown; verdict?: unknown };

function persistReview(context: ProposalContext, target: { repository: string; record: ProposalRecord; entry: ReviewEntry; caller: ProposalCaller }) {
  const { deps } = context;
  const { repository, record, entry, caller } = target;
  const previousVerdict = deps.store.reviews.read(repository).findLast(previous => previous.proposal === record.id && previous.author.id === entry.author.id && previous.verdict)?.verdict;
  const audit = {
    ...context.audit(record, [entry.head]),
    review: entry.id,
    ...(entry.verdict ? { verdict: entry.verdict } : {}),
    ...(entry.verdict && previousVerdict ? { previousVerdict } : {}),
  };
  const intent = caller.authority.reviewAudit?.(audit) ?? {
    requestId: entry.id,
    principal: { ...entry.author, kind: caller.reader.view ? 'person' : 'local' },
    action: entry.verdict ? 'approveProposal' : 'read',
    resource: { type: 'project', project: record.projects[0] },
    decision: 'allow' as const,
    rules: [],
    outcome: 'ok' as const,
    proposal: audit,
  };
  deps.store.reviews.append(repository, entry, intent);
  return audit;
}

/** Creates thread reads and queued writes over the proposal's own visibility and audit boundary. */
export function createProposalReviews(context: ProposalContext) {
  const { deps } = context;

  function visible(entry: ReviewEntry, caller: ProposalCaller) {
    if (!entry.anchor) return true;
    const parsed = parseAddress(entry.anchor);
    if (!parsed.ok || !parsed.address.project || !parsed.address.document) return false;
    return !caller.reader.view || caller.reader.view.canRead(parsed.address.project, parsed.address.document.join('/'));
  }

  async function thread(slug: string, id: string, caller: ProposalCaller) {
    const { repository, record } = context.find(slug, id, caller);
    const summary = await summarizeProposal(context, caller, repository, record, await readRepositoryRefs(context, repository));
    if (!summary) throw new HiddenResourceError();
    return deps.store.reviews.read(repository).filter(entry => entry.proposal === id && visible(entry, caller));
  }

  function anchorOf(value: unknown, projects: string[], caller: ProposalCaller) {
    if (value === undefined) return undefined;
    if (typeof value !== 'string') throw new BadRequestError('Invalid review anchor.');
    const parsed = parseAddress(value);
    if (
      !parsed.ok ||
      parsed.address.form !== 'absolute' ||
      !parsed.address.document ||
      !parsed.address.chain.length ||
      parsed.address.snapshot ||
      parsed.address.chain.some(segment => 'position' in segment)
    ) {
      throw new BadRequestError('Use an absolute item address for a review anchor.');
    }
    if (!projects.includes(parsed.address.project!) || !visible({ anchor: value } as ReviewEntry, caller)) throw new HiddenResourceError();
    return value;
  }

  async function addReview(slug: string, id: string, request: ReviewRequest, caller: ProposalCaller) {
    const { repository } = context.find(slug, id, caller);
    return deps.serialized(repository, async () => {
      const { record } = context.find(slug, id, caller);
      const head = await context.openTip(repository, record);
      if (head !== request.expectedTip) throw new ProposalRefusalError('stale-tip', 'The proposal changed. Review the current revision.');
      if (typeof request.body !== 'string' || request.body.length > 10_000) throw new BadRequestError('A review comment has at most 10000 characters.');
      if (request.verdict !== undefined && request.verdict !== 'approve' && request.verdict !== 'request-changes') throw new BadRequestError('Invalid review verdict.');
      if (!request.body.trim() && request.verdict === undefined) throw new BadRequestError('Write a comment.');
      if (request.verdict !== undefined) {
        const facts = await context.facts(repository, record);
        caller.authority.check('verdict', facts);
        if (!mayGiveVerdict({ allows: caller.authority.allows('verdict', facts) }, record)) throw new BadRequestError('Verdicts require approval authority.');
      }
      const anchor = anchorOf(request.anchor, record.projects, caller);
      if (anchor) {
        const choices = await proposalReviewAnchors(context, slug, id, caller);
        if (!choices.some(choice => choice.address === anchor || choice.previousAddress === anchor)) throw new BadRequestError('Choose a changed item from this proposal.');
      }
      const entry: ReviewEntry = {
        id: randomUUID(),
        proposal: id,
        author: context.actorOf(caller.reader),
        at: context.timestamp(),
        head,
        body: request.body.trim(),
        ...(anchor ? { anchor } : {}),
        ...(request.verdict ? { verdict: request.verdict } : {}),
      };
      const audit = persistReview(context, { repository, record, entry, caller });
      context.notify('reviewed', repository, record, { entry: entry.id, author: entry.author.id, ...(entry.verdict ? { verdict: entry.verdict } : {}) });
      return { result: entry, audit };
    });
  }

  const readThread = async (slug: string, id: string, caller: ProposalCaller) => resolvedReviewThread(context, { slug, id, entries: await thread(slug, id, caller) }, caller);
  const reviewAnchors = (slug: string, id: string, caller: ProposalCaller) => proposalReviewAnchors(context, slug, id, caller);
  return { thread, readThread, reviewAnchors, addReview };
}
