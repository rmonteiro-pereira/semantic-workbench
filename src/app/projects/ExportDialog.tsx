/** Downloads a project's files as a zip, with an optional Git bundle of its history. */
import React, { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { api, type ProjectInfo } from './api';
import { CompileDialog } from '../compile/CompileDialog';
import './export-dialog.css';
import { Select } from '../components/SelectField';

// Only saved files are exported. Edits that are still unsaved, in the open file or kept as
// drafts of text that does not validate, would be missing from the zip, so the dialog says so.
type Draft = { project: string; path: string };

type Props = {
  project: ProjectInfo;
  /** The open file when its editor text differs from what is saved. */
  dirty: Draft | null;
  /** Saves the open file now, so its edits are part of the export. */
  saveOpenFile: () => Promise<void>;
  onClose: () => void;
  onDone: (message: string) => void;
};

function useUnsavedDrafts(project: string, dirty: Draft | null) {
  const [stored, setStored] = useState<Draft[]>([]);
  useEffect(() => {
    api
      .drafts()
      .then(all => setStored(all.filter(draft => draft.project === project)))
      .catch(() => setStored([]));
  }, [project]);
  const open = dirty && dirty.project === project ? [dirty] : [];
  const paths = new Set([...stored, ...open].map(draft => draft.path));
  return { paths: [...paths].sort(), openFileIsUnsaved: open.length > 0 };
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function doneMessage(name: string, files: number, omitted: number) {
  const count = `${files} file${files === 1 ? '' : 's'}`;
  const left = omitted === 1 ? '1 file you cannot read' : `${omitted} files you cannot read`;
  return omitted ? `Exported ${count} of ${name}. Left out: ${left}.` : `Exported ${count} of ${name}.`;
}

function exportLabel(busy: boolean, savesFirst: boolean) {
  if (busy) return 'Exporting…';
  return savesFirst ? 'Save and export' : 'Export';
}

function UnsavedNote({ paths }: { paths: string[] }) {
  if (!paths.length) return <p className="export-note">Unsaved drafts are not exported.</p>;
  return (
    <div role="alert" className="delete-warning">
      <strong>These unsaved edits are not in the export:</strong>
      <ul>
        {paths.map(path => (
          <li key={path}>{path}</li>
        ))}
      </ul>
    </div>
  );
}

function usePublicationOption(project: string) {
  const [state, setState] = useState({ project: '', available: false, error: '' });
  useEffect(() => {
    let active = true;
    api.projects().then(
      projects => {
        if (active) setState({ project, available: Boolean(projects.find(candidate => candidate.slug === project)?.published), error: '' });
      },
      () => {
        if (active) setState({ project, available: false, error: 'Published status unavailable.' });
      },
    );
    return () => {
      active = false;
    };
  }, [project]);
  return state.project === project ? state : { available: false, error: '' };
}

/** Asks what to include, then downloads the zip the server streams. */
export function ExportDialog({ project, dirty, saveOpenFile, onClose, onDone }: Props) {
  const [includeHistory, setIncludeHistory] = useState(false);
  const [source, setSource] = useState<'editing' | 'published' | 'standard'>('editing');
  const [reviewingStandard, setReviewingStandard] = useState(false);
  const publication = usePublicationOption(project.slug);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { paths, openFileIsUnsaved } = useUnsavedDrafts(project.slug, dirty);

  const savesFirst = source === 'editing' && openFileIsUnsaved;
  function chooseSource(event: React.ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value === 'published' || event.target.value === 'standard' ? event.target.value : 'editing';
    setSource(next);
    if (next !== 'editing') setIncludeHistory(false);
  }

  async function exportNow(saveFirst: boolean) {
    setBusy(true);
    setError('');
    try {
      if (saveFirst) await saveOpenFile();
      const result = await api.exportProject(project.slug, includeHistory, source === 'published' ? 'published' : 'editing');
      downloadBlob(result.blob, result.fileName);
      onDone(doneMessage(project.name, result.files, result.omitted));
    } catch (error) {
      setError(`Nothing was downloaded: ${(error as Error).message}`);
      setBusy(false);
    }
  }

  const footer = (
    <>
      <button type="button" onClick={onClose} disabled={busy}>
        Cancel
      </button>
      {savesFirst && (
        <button type="button" onClick={() => void exportNow(false)} disabled={busy}>
          Export without them
        </button>
      )}
      {source === 'standard' ? (
        <button type="button" className="primary" onClick={() => setReviewingStandard(true)}>
          Review standard Ossie
        </button>
      ) : (
        <button type="button" className="primary" disabled={busy} onClick={() => void exportNow(savesFirst)}>
          {exportLabel(busy, savesFirst)}
        </button>
      )}
    </>
  );

  if (reviewingStandard) return <CompileDialog project={project} onClose={onClose} />;

  return (
    <Modal title={`Export ${project.name}`} onCancel={onClose} footer={footer} size="narrow">
      <p className="dialog-intro">Downloads a .zip of the project's files in their folders. Files that Git ignores are left out. You can include the full change history.</p>
      <label>
        Files to export
        <Select aria-label="Files to export" value={source} onChange={chooseSource} disabled={busy}>
          <option value="editing">Working copy (saved files)</option>
          {publication.available && <option value="published">Published</option>}
          <option value="standard">Standard Ossie (compiled)</option>
        </Select>
      </label>
      {source === 'published' && <p className="export-note">Only committed files in the published snapshot are included. Drafts and Git history are excluded.</p>}
      {source === 'standard' && (
        <p className="export-note">Compiles the published snapshot to standard Ossie. You review what would be dropped before anything is downloaded. Your files are not changed.</p>
      )}
      {publication.error && <p className="export-note">{publication.error}</p>}
      <fieldset className="export-choice">
        <label className="check-row">
          <input type="checkbox" disabled={source !== 'editing'} checked={includeHistory} onChange={event => setIncludeHistory(event.target.checked)} />
          <span className="choice-text">
            <span className="choice-title">Include Git history</span>
            <span className="choice-hint">Includes the full change history in a file you can reopen with Git.</span>
          </span>
        </label>
      </fieldset>
      {source === 'editing' && <UnsavedNote paths={paths} />}
      {error && (
        <p role="alert" className="dialog-error">
          {error}
        </p>
      )}
    </Modal>
  );
}
