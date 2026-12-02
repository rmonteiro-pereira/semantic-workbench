import { SectionStatus } from './SectionStatus';
import { useCallback, useState } from 'react';
import { AdminConfirmation } from './AdminConfirmation';
import { AdminPane, type PaneProps } from './AdminPane';
import { SelectField } from './SelectField';
import { whenLabel } from './helpers';
import { adminApi, problemText } from './api';
import { useAdminData } from './useAdminData';
import { DryRunResult } from './ReviewChange';
import { DiffView } from '../scm/DiffView';
import type { DryRun, VersionDiff } from './types';

/** Compares administration versions and rolls back after reviewing who gains or loses access. */
export function VersionHistory({ area = '', backLabel, onBack }: PaneProps & { area?: string; backLabel: string }) {
  const load = useCallback(async () => {
    const current = await adminApi.versions();
    const versions = area ? await adminApi.versions(area) : current;
    return { versions, baseVersion: current[0]?.version ?? '' };
  }, [area]);
  const { data, error: loadError, reload } = useAdminData(load);
  const [selected, setSelected] = useState('');
  const [against, setAgainst] = useState('');
  const [diff, setDiff] = useState<VersionDiff[] | null>(null);
  const [error, setError] = useState('');
  const [review, setReview] = useState<DryRun | null>(null);
  const [busy, setBusy] = useState(false);
  // People read a version by its date and message; the commit ID is only the API's handle for it.
  function versionName(version: string) {
    const entry = data?.versions.find(item => item.version === version);
    return entry ? `${whenLabel(entry.at)} · ${entry.message}` : version.slice(0, 7);
  }
  function clearComparison() {
    setDiff(null);
    setReview(null);
  }
  async function compare() {
    setBusy(true);
    setError('');
    clearComparison();
    try {
      setDiff(await adminApi.diff(selected, against));
    } catch (problem) {
      setError(problemText(problem));
    } finally {
      setBusy(false);
    }
  }
  async function previewRollback() {
    setBusy(true);
    setError('');
    setReview(null);
    try {
      setReview(await adminApi.dryRun({ rollbackTo: selected }));
    } catch (problem) {
      setError(`Review rollback to ${versionName(selected)}: ${problemText(problem)}`);
    } finally {
      setBusy(false);
    }
  }
  async function rollback() {
    if (!review) return;
    setBusy(true);
    setError('');
    try {
      await adminApi.rollback(selected, data?.baseVersion ?? '', review.dryRunId);
      clearComparison();
      reload();
    } catch (problem) {
      setReview(null);
      setError(`Roll back ${versionName(selected)}: ${problemText(problem)}`);
    } finally {
      setBusy(false);
    }
  }
  function beforeLabel(before: string) {
    if (against) return versionName(against);
    return before === '' ? 'Not present before this version' : 'Previous version';
  }
  function selectVersion(value: string) {
    setSelected(value);
    clearComparison();
  }
  function selectAgainst(value: string) {
    setAgainst(value);
    clearComparison();
  }
  return (
    <AdminPane title="Version history" backLabel={backLabel} onBack={onBack}>
      <SectionStatus subject="the version history" loading={!data && !loadError} error={loadError} onRetry={reload} />
      {error && <p role="alert">{error}</p>}
      <SelectField label="Version" value={selected} onChange={event => selectVersion(event.target.value)}>
        <option value="">Choose a version</option>
        {data?.versions.map(item => (
          <option key={item.version} value={item.version}>
            {whenLabel(item.at)} · {item.author} · {item.message}
          </option>
        ))}
      </SelectField>
      <SelectField label="Compare against" value={against} onChange={event => selectAgainst(event.target.value)}>
        <option value="">Previous version</option>
        {data?.versions.map(item => (
          <option key={item.version} value={item.version}>
            {whenLabel(item.at)} · {item.message}
          </option>
        ))}
      </SelectField>
      <button disabled={!selected || busy} onClick={compare}>
        Show diff
      </button>
      {diff?.map(file => (
        <DiffView
          key={file.file}
          filename={file.file}
          before={file.before}
          after={file.after}
          newFile={!against && file.before === ''}
          beforeExists={file.before !== ''}
          beforeLabel={beforeLabel(file.before)}
          afterLabel={versionName(selected)}
          label={file.file}
        />
      ))}
      <button disabled={!selected || busy || !diff} onClick={previewRollback}>
        Roll back
      </button>
      {review && (
        <AdminConfirmation
          title="Confirm rollback"
          onCancel={() => setReview(null)}
          cancelLabel="Cancel rollback"
          actions={
            <button className="primary" disabled={busy} onClick={rollback}>
              Confirm rollback
            </button>
          }
        >
          <p>Restoring {versionName(selected)} creates a new commit. Review who gains or loses access, then confirm.</p>
          <DryRunResult result={review} />
        </AdminConfirmation>
      )}
    </AdminPane>
  );
}
