import { useId, useState } from 'react';
import type { ProposalView } from '../../shared/proposals/proposal';
import type { ReviewAnchor, ReviewVerdict } from '../../shared/proposals/review';
import { SelectField } from '../admin/SelectField';
import { proposals } from './api';
import { problemText } from './proposal-wording';

type Props = { project: string; view: ProposalView; anchors: ReviewAnchor[]; anchoringUnavailable: boolean; loading: boolean; onChanged: () => Promise<void> };

/** Composes comments and verdicts against the revision currently shown in the proposal. */
export function ProposalReviewForm({ project, view, anchors, anchoringUnavailable, loading, onChanged }: Props) {
  const [body, setBody] = useState('');
  const [anchor, setAnchor] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const commentId = useId();
  const permission = view.reviewPermissions;
  const effectiveAnchor = anchoringUnavailable ? '' : anchor;
  const selectedAnchor = !effectiveAnchor || anchors.some(choice => choice.address === effectiveAnchor);

  async function submit(verdict?: ReviewVerdict) {
    if (!view.tip) return;
    setBusy(true);
    setFailure(null);
    setNotice(null);
    try {
      if (verdict) await proposals.verdict(project, view.id, view.tip, body, verdict);
      else await proposals.comment(project, view.id, view.tip, body, effectiveAnchor || undefined);
      setBody('');
      setNotice(verdict ? 'Verdict recorded.' : 'Comment added.');
    } catch (error) {
      setFailure(problemText(error));
    }
    await onChanged();
    setBusy(false);
  }

  function addComment() {
    void submit();
  }
  function approve() {
    void submit('approve');
  }
  function requestChanges() {
    void submit('request-changes');
  }
  function changeBody(event: React.ChangeEvent<HTMLTextAreaElement>) {
    setBody(event.currentTarget.value);
  }
  function changeAnchor(event: React.ChangeEvent<HTMLSelectElement>) {
    setAnchor(event.currentTarget.value);
  }

  return (
    <div className="proposal-detail">
      {permission?.comment && (
        <>
          <label className="proposal-field" htmlFor={commentId}>
            Review comment
            <textarea id={commentId} value={body} maxLength={10_000} onChange={changeBody} disabled={busy} rows={3} />
          </label>
          <SelectField label="Comment on" value={effectiveAnchor} onChange={changeAnchor} disabled={busy || loading || anchoringUnavailable}>
            <option value="">Whole proposal</option>
            {anchors.map(choice => (
              <option key={choice.address} value={choice.address}>
                {choice.name} · {choice.project} · {choice.address}
              </option>
            ))}
          </SelectField>
          {!selectedAnchor && <p role="status">The selected item changed. Choose an item again before commenting.</p>}
          <div className="proposal-actions">
            <button disabled={busy || loading || !body.trim() || !selectedAnchor} onClick={addComment}>
              Add comment
            </button>
            {permission.verdict && (
              <>
                <button disabled={busy || loading} onClick={approve}>
                  Approve proposal
                </button>
                <button disabled={busy || loading} onClick={requestChanges}>
                  Request changes
                </button>
              </>
            )}
          </div>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {failure && <p role="alert">{failure}</p>}
    </div>
  );
}
