import type { ReviewThreadEntry } from '../../shared/proposals/review';

/** Presents a review entry with its revision, original locator and current anchor. */
export function ProposalReviewEntry({ entry, tip, author }: { entry: ReviewThreadEntry; tip: string | null; author?: string }) {
  const stale = Boolean(entry.verdict === 'approve' && entry.head !== tip);
  return (
    <li className="scm-note proposal-review-entry">
      <p>
        <strong>{entry.author.name}</strong> · <time dateTime={entry.at}>{new Date(entry.at).toLocaleString()}</time>
      </p>
      {entry.verdict && <p>{entry.verdict === 'approve' ? 'Approved' : 'Changes requested'}</p>}
      {stale && <p>Earlier revision. This verdict does not count for the current revision.</p>}
      {entry.verdict === 'approve' && entry.author.id === author && <p>The proposal author’s approval does not count.</p>}
      {entry.body && <p className="proposal-review-body">{entry.body}</p>}
      {entry.anchor && (
        <p>
          Item: <code>{entry.currentAnchor ?? entry.anchor}</code>
        </p>
      )}
      {entry.currentAnchor && entry.currentAnchor !== entry.anchor && (
        <p>
          Originally: <code>{entry.anchor}</code>
        </p>
      )}
      {entry.anchorMissing && <p>This item is no longer available at the proposal’s current revision.</p>}
    </li>
  );
}
