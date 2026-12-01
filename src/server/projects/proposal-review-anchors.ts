import { parseAddress } from '../../shared/core/item-address';
import type { ReviewAnchor, ReviewEntry, ReviewThreadEntry } from '../../shared/proposals/review';
import { compareCapturedItems } from './item-diff';
import { resolvePublishedForCaller } from './address-resolution';
import type { ProposalCaller, ProposalContext } from './proposal-context';
import type { LoadedDiffSide } from './item-diff-sides';

/** Derives changed-item choices from the existing comparison engine and readable proposal revisions. */
export async function proposalReviewAnchors(context: ProposalContext, slug: string, id: string, caller: ProposalCaller): Promise<ReviewAnchor[]> {
  const { repository, record } = context.find(slug, id, caller);
  const tip = (await context.deps.refs.readTip(repository, id)) ?? record.outcome?.tip;
  if (!tip) return [];
  const result: ReviewAnchor[] = [];
  for (const project of record.projects.filter(project => context.canRead(caller.reader, project))) {
    const [previous, current] = await Promise.all([context.deps.reviewSide(project, record.base, caller.reader), context.deps.reviewSide(project, tip, caller.reader)]);
    const diff = compareCapturedItems(project, previous, current);
    result.push(
      ...diff.changes
        .filter(change => {
          const parsed = parseAddress(change.address);
          return !change.ambiguous && parsed.ok && !parsed.address.chain.some(segment => 'position' in segment);
        })
        .map(({ address, previousAddress, name, state }) => ({ address, previousAddress, name, project, state })),
    );
  }
  return result;
}

/** Resolves stored locators through the history of the same proposal revision, preserving the original anchor. */
export async function resolvedReviewThread(context: ProposalContext, target: { slug: string; id: string; entries: ReviewEntry[] }, caller: ProposalCaller): Promise<ReviewThreadEntry[]> {
  const { slug, id, entries } = target;
  const { repository, record } = context.find(slug, id, caller);
  const tips = await context.deps.refs.listTips(repository);
  const head = tips.open.get(id) ?? tips.closed.get(id) ?? record.outcome?.tip;
  if (!head) return entries;
  const loaded = new Map<string, Promise<LoadedDiffSide>>();
  function load(project: string) {
    if (!record.projects.includes(project) || !context.canRead(caller.reader, project)) return Promise.resolve(null);
    if (!loaded.has(project)) loaded.set(project, context.deps.reviewSide(project, head!, caller.reader));
    return loaded.get(project)!;
  }
  return Promise.all(
    entries.map(async entry => {
      if (!entry.anchor) return entry;
      const result = await resolvePublishedForCaller(entry.anchor, caller.reader, load);
      return result.status === 'found' ? { ...entry, currentAnchor: result.address } : { ...entry, anchorMissing: true };
    }),
  );
}
