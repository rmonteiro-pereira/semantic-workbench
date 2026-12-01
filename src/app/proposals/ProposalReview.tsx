import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProposalView } from '../../shared/proposals/proposal';
import type { ReviewAnchor, ReviewThreadEntry } from '../../shared/proposals/review';
import { ProposalReviewForm } from './ProposalReviewForm';
import { proposals } from './api';
import { problemText } from './proposal-wording';
import { ProposalReviewEntry } from './ProposalReviewEntry';

type Props = { project: string; view: ProposalView; version: number; onChanged: () => void };

function useReview(project: string, id: string, tip: string | null, version: number) {
  const generation = useRef(0);
  const [entries, setEntries] = useState<ReviewThreadEntry[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    const requestGeneration = ++generation.current;
    setLoading(true);
    try {
      const thread = await proposals.thread(project, id);
      if (requestGeneration !== generation.current) return;
      setEntries(thread);
      setProblem(null);
    } catch (error) {
      if (requestGeneration === generation.current) setProblem(problemText(error));
    } finally {
      if (requestGeneration === generation.current) setLoading(false);
    }
  }, [project, id]);
  useEffect(() => {
    void reload();
  }, [reload, tip, version]);
  return { entries, problem, loading, reload };
}

function useReviewAnchors(project: string, id: string, tip: string | null, version: number) {
  const [anchors, setAnchors] = useState<ReviewAnchor[]>([]);
  const [unavailable, setUnavailable] = useState(true);
  useEffect(() => {
    let active = true;
    setUnavailable(true);
    setAnchors([]);
    void proposals.reviewAnchors(project, id).then(
      choices => {
        if (!active) return;
        setAnchors(choices);
        setUnavailable(false);
      },
      () => {
        if (active) setUnavailable(true);
      },
    );
    return () => {
      active = false;
    };
  }, [project, id, tip, version]);
  return { anchors, unavailable };
}

/** Shows a live proposal thread with optional changed-item comments and authorized verdicts. */
export function ProposalReview({ project, view, version, onChanged }: Props) {
  const { entries, problem, loading, reload } = useReview(project, view.id, view.tip, version);
  const { anchors, unavailable } = useReviewAnchors(project, view.id, view.tip, version);
  async function changed() {
    await reload();
    onChanged();
  }
  return (
    <section className="proposal-review proposal-detail" aria-label="Proposal review">
      <h4>Review</h4>
      {loading && <p role="status">Loading review…</p>}
      {problem && <p role="alert">{problem}</p>}
      {!loading && !problem && entries.length === 0 && <p>No comments or verdicts yet.</p>}
      <ol className="proposal-detail">
        {entries.map(entry => (
          <ProposalReviewEntry key={entry.id} entry={entry} tip={view.tip} author={view.createdBy} />
        ))}
      </ol>
      <ProposalReviewForm project={project} view={view} anchors={anchors} anchoringUnavailable={unavailable} loading={loading || Boolean(problem)} onChanged={changed} />
    </section>
  );
}
