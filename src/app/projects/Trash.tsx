/** Restores or permanently deletes trash entries, offering alternate paths instead of overwriting
 * files. */
import { useCapabilities } from '../auth/Capabilities';
import React, { useEffect, useState } from 'react';
import { RecordList, type RecordColumn } from '../components/RecordList';
import { EmptyState } from './EmptyState';
import { Modal } from './Modal';
import { api, type TrashItem } from './api';
import { trashSections } from './trash-sections';
// Restore or permanently delete trash entries; emptying the trash asks for confirmation. A restore
// never overwrites; when the location is taken, the free alternative is offered.
// How a trash entry reads in the list.
function entryLabel(item: TrashItem) {
  if (item.kind === 'file') return `${item.path} (${item.projectName})`;
  if (item.kind === 'repository') return `Repository ${item.projectName} with its projects`;
  if (item.kind === 'subproject') return `Folder of project ${item.projectName}`;
  return `Project ${item.projectName}`;
}
const trashColumns: RecordColumn<TrashItem>[] = [
  { label: 'Item', value: item => <strong>{entryLabel(item)}</strong> },
  {
    label: 'Deleted',
    value: item => new Date(item.deletedAt).toLocaleString() + (item.batchId ? ' · by Clear' : ''),
  },
];

/** Reviews trash entries and offers restore or confirmed permanent deletion. */
export function TrashDialog({
  onClose,
  version,
  selectedProject,
  selectedProjectName,
  onSelectProject,
}: {
  onClose: () => void;
  version: number;
  selectedProject: string;
  selectedProjectName: string;
  onSelectProject: (project: string) => boolean;
}) {
  const access = useCapabilities();
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const [occupied, setOccupied] = useState<{
    id: string;
    message: string;
    suggestion: { toProject?: string; toPath?: string };
  } | null>(null);
  const load = () =>
    api
      .trash()
      .then(setItems)
      .catch(e => setError(e.message));
  useEffect(() => {
    load();
  }, [version]);
  async function act(run: () => Promise<unknown>) {
    setError('');
    try {
      await run();
      await load();
    } catch (error) {
      setError((error as Error).message);
    }
  }
  async function restore(id: string, target = {}) {
    setError('');
    setOccupied(null);
    try {
      await api.restore(id, target);
      await load();
    } catch (error: any) {
      if (error.status === 409 && error.body?.suggestion) setOccupied({ id, message: error.body.message, suggestion: error.body.suggestion });
      else setError(error.message);
    }
  }
  function rowActions(trashItem: TrashItem) {
    if (confirming === trashItem.entryId) {
      return (
        <>
          <span className="trash-confirm">Delete permanently?</span>
          <button onClick={() => setConfirming(null)}>No</button>
          <button className="danger" onClick={() => act(() => api.purge(trashItem.entryId))}>
            Yes, delete
          </button>
        </>
      );
    }
    return (
      <>
        <button hidden={!access.can('restoreOwn', trashItem.project)} onClick={() => restore(trashItem.entryId)}>
          Restore
        </button>
        <button className="destructive" hidden={!access.can('purge')} onClick={() => setConfirming(trashItem.entryId)}>
          Delete permanently
        </button>
      </>
    );
  }

  function renderList(label: string, records: TrashItem[]) {
    return <RecordList label={label} records={records} columns={trashColumns} recordKey={item => item.entryId} actions={rowActions} className="trash-list" />;
  }
  const sections = trashSections(items ?? [], selectedProject);
  const count = items?.length ?? 0;
  const emptyingNote = confirming === '*' ? `Permanently delete all ${count} item${count === 1 ? '' : 's'} in the trash, from every project? This cannot be undone.` : undefined;
  function emptyTrash() {
    setConfirming(null);
    void act(() => api.emptyTrash());
  }

  function switchProject(project: string) {
    if (onSelectProject(project)) onClose();
  }

  const footer =
    confirming === '*' ? (
      <>
        <button onClick={() => setConfirming(null)}>Cancel</button>
        <button className="danger" onClick={emptyTrash}>
          Empty trash
        </button>
      </>
    ) : (
      <>
        {access.can('purge') && !!items?.length && (
          <button className="destructive" onClick={() => setConfirming('*')}>
            Empty trash
          </button>
        )}
        <button onClick={onClose}>Close</button>
      </>
    );
  // The dialog widens for the table of deleted items; loading and the empty note keep main's width.
  const hasRecords = (items?.length ?? 0) > 0;
  let dialogBody: React.ReactNode;
  if (items === null) {
    dialogBody = <p>Loading…</p>;
  } else if (items.length === 0) {
    dialogBody = <EmptyState title="Nothing here yet">Deleted projects and files stay here until you empty the trash.</EmptyState>;
  } else {
    dialogBody = (
      <>
        {[...new Set(sections.otherFiles.map(item => item.project))].map(project => (
          <section key={project} aria-label={`Deleted files in ${project}`}>
            <h3>Deleted files in {sections.otherFiles.find(item => item.project === project)!.projectName}</h3>
            <button type="button" onClick={() => switchProject(project)}>
              Switch to project
            </button>
            {renderList(
              'Deleted files in ' + project,
              sections.otherFiles.filter(item => item.project === project),
            )}
          </section>
        ))}
        {sections.files.length > 0 && (
          <section aria-label="Deleted files">
            <h3>Deleted files in {selectedProjectName}</h3>
            {renderList('Deleted files', sections.files)}
          </section>
        )}
        {sections.projects.length > 0 && (
          <section aria-label="Deleted projects">
            <h3>Deleted projects</h3>
            {renderList('Deleted projects', sections.projects)}
          </section>
        )}
      </>
    );
  }
  return (
    <Modal title="Trash" size={hasRecords ? 'wide' : undefined} onCancel={onClose} className="trash-dialog" footer={footer} footerNote={emptyingNote}>
      {dialogBody}
      {occupied && (
        <div role="alert" className="delete-warning">
          <p>{occupied.message}</p>
          <button onClick={() => restore(occupied.id, occupied.suggestion)}>Restore as {occupied.suggestion.toPath ?? occupied.suggestion.toProject}</button>
        </div>
      )}
      {error && (
        <p role="alert" className="dialog-error">
          {error}
        </p>
      )}
    </Modal>
  );
}
