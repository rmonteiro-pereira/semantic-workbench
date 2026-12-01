import { createDependentsRegistry } from '../../mesh/dependents-registry';
import { committedAddressHistoryFile } from '../address-migrations';
import { type Cache } from '../cache';
import { createEvents } from '../events';
import { createGit } from '../git';
import { createJournal } from '../journal';
import { copyLayout, type DataLayout } from '../paths';
import { createScanner } from '../scanner';
import { type ProjectEntry } from '../state';
import { createWatcher } from '../watcher';
import { createTrash } from '../trash';
import { type Place } from '../working-copies';
import { prepareLocalCommit } from '../local-publication';
import { createUnpublishedWork } from '../unpublished-work';
import { createImportBatch } from './import-batch';
import { createDocumentSave } from './document-save';
import { createFileMove } from './file-move';
import type { State } from '../state';
import type { WorkingCopies } from '../working-copies';
import type { WorkspaceOptions } from '../workspace';

/** Services used by the workspace files operations. */
type Context = {
  layout: DataLayout;
  git: ReturnType<typeof createGit>;
  gitAvailable: boolean;
  journal: ReturnType<typeof createJournal>;
  state: State;
  scanner: ReturnType<typeof createScanner>;
  cache: Cache;
  copies: WorkingCopies;
  events: ReturnType<typeof createEvents>;
  lock: <T>(key: string, work: () => Promise<T> | T) => Promise<T>;
  projects: () => ProjectEntry[];
  entry: (slug: string) => ProjectEntry;
  registrySteps: (staging: string, next: ProjectEntry[]) => { from: string; to: string }[];
  projectLock: (place: Place, slug: string) => string;
  rescanIn: (place: Pick<Place, 'scanner' | 'tags'>, slug: string) => ReturnType<ReturnType<typeof createScanner>['scan']>;
  rescan: (slug: string) => ReturnType<ReturnType<typeof createScanner>['scan']>;
  watcher: ReturnType<typeof createWatcher> | null;
  notifySuggestions: () => void;
  examplesDir: string;
  options: WorkspaceOptions;
  localCommit: (files: DataLayout, project: string) => Promise<string>;
  unpublished: ReturnType<typeof createUnpublishedWork>;
  dependents: ReturnType<typeof createDependentsRegistry>;
};

/** Creates the workspace files operations over the existing services. */
export function createWorkspaceFiles(context: Context) {
  const {
    layout,
    git,
    gitAvailable,
    journal,
    state,
    scanner,
    cache,
    copies,
    events,
    lock,
    projects,
    entry,
    registrySteps,
    projectLock,
    rescanIn,
    rescan,
    watcher,
    notifySuggestions,
    examplesDir,
    options,
    localCommit,
    unpublished,
    dependents,
  } = context;
  const importBatch = createImportBatch({
    layout,
    git,
    gitAvailable,
    journal,
    state,
    scanner,
    cache,
    copies,
    events,
    lock,
    projects,
    entry,
    registrySteps,
    projectLock,
    rescanIn,
    watchProject: slug => watcher?.add(slug),
    notifySuggestions,
    examplesDir,
    prepareCommit: options.reconcilePublished ? undefined : directory => prepareLocalCommit(git, directory),
  });
  const { createProjectFolder } = importBatch;
  const trash = createTrash({
    layout,
    head: localCommit,
    async committedAddressHistory(files, project) {
      const commit = await localCommit(files, project);
      return commit ? committedAddressHistoryFile(git, files, project, commit) : null;
    },
    state,
    journal,
    lock,
    projects,
    registrySteps,
    now: options.now,
    emit: (e, d, tags) => events.emit(e, d, tags),
    withCurrentReaders: (event, tags) => events.withCurrentReaders(event, tags),
    copyLayout: copy => copyLayout(layout, copy),
    afterFiles: (slug, copy) => (copy ? rescanIn(copies.placeOf(copy), slug) : rescan(slug)),
    writeCopy: async (reader, slug) => (await copies.writePlace(reader, slug)).copy,
    archiveCopies: (removed, entryDir) => unpublished.archiveCopies(removed, entryDir),
    removeCopies: entryDir => unpublished.removeCopies(entryDir),
    projectsRemoved: dependents.invalidate,
    forgetProject: slug => {
      watcher?.remove(slug);
      cache.removeProject(slug);
      cache.removeProjectFromCopies(slug);
      notifySuggestions();
    },
    adoptProject: async slug => {
      await scanner.scan(slug);
      watcher?.add(slug);
      notifySuggestions();
    },
    createProject: (name, origin, files) => createProjectFolder(name, origin, files),
  });
  const documentSave = createDocumentSave({ layout, git, gitAvailable, localCommit, journal, state, copies, trash, lock, entry, projectLock, rescanIn });
  const { saveFile } = documentSave;
  const { moveFile } = createFileMove({ layout, localCommit, journal, state, copies, lock, entry, projectLock, rescanIn });

  return { importBatch, createProjectFolder, trash, documentSave, saveFile, moveFile };
}
