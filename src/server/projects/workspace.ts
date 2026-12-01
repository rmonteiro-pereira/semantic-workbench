import { createWorkspaceFiles } from './workspace/files';
import { createWorkspaceWatching } from './workspace/watching';
import { createWorkspacePublishing } from './workspace/publishing';
import { createWorkspaceWorkingCopies } from './workspace/working-copies';
import { createWorkspaceDocuments } from './workspace/documents';
import { createWorkspaceSuggestions } from './workspace/suggestions';
import { createWorkspaceGrouping } from './workspace/grouping';
import { createWorkspacePublicationStartup } from './workspace/publication-startup';
import { createWorkspaceRegistration } from './workspace/registration';
import { createWorkspaceExport } from './workspace/export';
// Coordinates project files, durable state, and workspace services. Project folders are the source
// of truth; the SQLite cache can be rebuilt.

import { upgradePublications } from '../auth/operation-execution';
import type { PublicationObserver } from './local-publication';
import { convertAddressKeys } from './address-key-conversion';
import { DEPENDENCY_MANIFEST_PATH } from '../../shared/tessera/dependency-manifest';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { atomicWriteJson } from './atomic';
import { createCache, type Cache } from './cache';
import { createEvents } from './events';
import { createGit, type RemoteCredential } from './git';
import { createJournal, type JournalHooks, type RecoveryOutcome } from './journal';
import { dataLayout, locationOf, projectDir, projectPrefix, repoDir, projectPath, assertSlug, PathError, type DataLayout } from './paths';
import { createScanner } from './scanner';
import { createState, type ProjectEntry } from './state';
import { migrateLegacy, type MigrationReport } from './migration';
import { deleteImpact as reportDeleteImpact, guardDeletion } from './trash';
import { migrateLegacyPublicationNotices } from './scm-published';
import { createPublication } from './publication';
import { createPublishedPointers } from './published-pointer';
import { createItemDiffSides } from './item-diff-sides';
import { createPublishedSnapshots } from './published-snapshot';
import { createWorktrees, personalBranch } from './worktrees';
import { projectLockKey, type Place } from './working-copies';
import { createLocalPublication } from './local-publication';
import { createUnpublishedWork } from './unpublished-work';
import { rollBackInterruptedClones, type AssignProject, type FolderRequest } from './clone';
import { preflight } from './workspace/import-batch';
import { applyPatches } from './workspace/document-save';
import { LOCAL_READER, type Reader } from './reader';
import { BadRequestError } from './errors';
import { type IndexedFile } from './suggestions';
import { NotFoundError } from './errors';
import {} from '../auth/guards';

export { StaleError, NotFoundError, GoneError, OccupiedError, ConflictError } from './errors';
export { importMessage, type ImportFile, type ImportCommit } from './workspace/import-batch';
export { applyPatches };
/** Storage, Git, watching, and test-hook options for opening a workspace. */
export type WorkspaceOptions = {
  root?: string;
  cacheDir?: string | null;
  gitBinary?: string;
  watch?: boolean;
  examplesDir?: string;
  rescanMs?: number;
  debounceMs?: number;
  now?: () => number;
  /** How long a person's working copy stays watched without use; 30 minutes by default. */
  copyIdleMs?: number;
  migrationHooks?: Parameters<typeof migrateLegacy>[1];
  journalHooks?: JournalHooks;
  /** Tests stop a publication after one of its durable steps to prove restart recovery. */
  publicationStage?: (stage: 'intent' | 'ref' | 'pointer') => void;
  /**
   * Server mode: at start-up, restores files that local-mode deletions left deleted in the
   * published checkout, and refuses to start on any other change there.
   */
  reconcilePublished?: boolean;
  /** Where a structured start-up line goes; the console by default. */
  log?: (line: string) => void;
};

export { revisionOf } from './workspace/documents';
/** Recovers and opens workspace services, scans projects, and optionally starts watchers. */
export async function openWorkspace(options: WorkspaceOptions = {}) {
  const layout: DataLayout = dataLayout(options.root, options.cacheDir);
  for (const dir of [layout.projects, layout.state, layout.trash, layout.backup]) mkdirSync(dir, { recursive: true });
  const state = createState(layout);
  const pointers = createPublishedPointers(state);
  const journal = createJournal(layout, options.journalHooks);
  const events = createEvents({
    suggestionIndex: () => indexedFiles(LOCAL_READER),
    sharedSuggestionCount: index => suggestionsFrom(index, LOCAL_READER).length,
  });
  // Unregistered slugs fall back to folders with the same name; registered projects use the
  // registry.
  layout.locate = slug => {
    const e = state.registry().projects.find(p => p.slug === slug);
    return e ? locationOf(e) : undefined;
  };
  const git = createGit({
    projectsRoot: layout.projects,
    worktreesRoot: layout.worktrees,
    binary: options.gitBinary,
  });
  const gitAvailable = await git.available();
  const identityConfigured = gitAvailable && (await git.identity());
  const recovery: RecoveryOutcome[] = journal.recover();
  recovery.push(...rollBackInterruptedClones(layout));
  const migration: MigrationReport | null = await migrateLegacy({ layout, state, journal, git, gitAvailable, identityConfigured }, options.migrationHooks);
  convertAddressKeys({ layout, journal });
  mkdirSync(dirname(layout.cache), { recursive: true });
  const cache: Cache = createCache(layout.cache);
  const scanner = createScanner(layout, cache, git, () => gitAvailable);
  let snapshotRegistry = state.registry().projects;
  function registryVersion() {
    const version = statSync(layout.registry, { throwIfNoEntry: false });
    return version ? `${version.ino}:${version.mtimeMs}:${version.ctimeMs}:${version.size}` : 'missing';
  }
  let snapshotRegistryVersion = registryVersion();
  function snapshotProjects() {
    const version = registryVersion();
    if (version !== snapshotRegistryVersion) {
      snapshotRegistry = state.registry().projects;
      snapshotRegistryVersion = version;
    }
    return snapshotRegistry;
  }
  const snapshots = createPublishedSnapshots({
    git,
    directory: repository => join(layout.projects, repository),
    cache,
    projects: snapshotProjects,
    pointers,
    gitAvailable: () => gitAvailable,
  });
  const examplesDir = options.examplesDir ?? 'public/examples';
  // One queue for registry changes and one per project for file mutations.
  const locks = new Map<string, Promise<unknown>>();
  function lock<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
    const next = (locks.get(key) ?? Promise.resolve()).catch(() => {}).then(fn);
    locks.set(key, next);
    next
      .catch(() => {})
      .finally(() => {
        if (locks.get(key) === next) locks.delete(key);
      });
    return next;
  }
  const projects = () => state.registry().projects;
  const entry = (slug: string) => {
    const projectEntry = projects().find(p => p.slug === assertSlug(slug));
    if (!projectEntry) throw new NotFoundError('Project not found.');
    return projectEntry;
  };
  const watching = createWorkspaceWatching({ layout, options, git, gitAvailable, snapshots, scanner, events, projects, entry, notifySuggestions, closed: () => closed });
  const { rescanIn, rescan } = watching;
  const projectLock = (place: Place, slug: string) => projectLockKey(slug, place.copy);
  // Replace the registry with two renames inside a journal: current → staging, staged → current.
  function registrySteps(stateStaging: string, next: ProjectEntry[]) {
    atomicWriteJson(join(stateStaging, 'projects.json'), { formatVersion: 1, projects: next });
    return [...(existsSync(layout.registry) ? [{ from: layout.registry, to: join(stateStaging, 'projects.previous.json') }] : []), { from: join(stateStaging, 'projects.json'), to: layout.registry }];
  }
  const suggestionOperations = createWorkspaceSuggestions({ projects, state, copies: () => copies, published: () => published, notifySuggestions, moveFile: (...args) => moveFile(...args) });
  const { indexedFiles, suggestionsFrom, personalIndex, suggestions, acceptSuggestion, rejectSuggestion } = suggestionOperations;
  let closed = false;
  // A payload-free trigger: the event hub debounces it and counts for each connected client.
  function notifySuggestions() {
    if (!closed) events.emit('suggestions', {}, { audience: 'all' });
  }
  async function localCommit(files: DataLayout, project: string): Promise<string> {
    return gitAvailable ? ((await git.head(repoDir(files, project))) ?? '') : '';
  }
  const documents = createWorkspaceDocuments({
    projects,
    entry,
    state,
    copies: () => copies,
    repoOf: slug => repoOf(slug),
    published: () => published,
    createProjectFolder: (...args) => createProjectFolder(...args),
    saveFile: (...args) => saveFile(...args),
  });
  const { readFile, resolveId, documentsFor, documentIndexFor, dependencyCandidateDocuments } = documents;
  const grouping = createWorkspaceGrouping({ layout, git, journal, state, projects, copies: () => copies, lock, localCommit, snapshots, readFile, resolveId });
  const watcher = watching.startWatcher();
  const publication = createPublication({
    git,
    pointers,
    directory: repository => join(layout.projects, repository),
    readable: candidate => snapshots.validate(candidate),
    supersede: () => snapshots.supersede(),
    stage: options.publicationStage,
  });
  const localPublication = createLocalPublication({
    git,
    pointers,
    publication,
    directory: repository => join(layout.projects, repository),
  });
  const worktrees = createWorktrees({
    layout,
    git,
    people: () => copies.owners(),
    publication,
  });
  const { reconcilePublishedCheckouts, initializePublications } = createWorkspacePublicationStartup({ layout, git, gitAvailable, state, pointers, publication, worktrees, projects, options });
  if (gitAvailable)
    await upgradePublications(async () => {
      for (const [repository, pointer] of pointers.entries()) {
        if (!pointer.intent) continue;
        const directory = join(layout.projects, repository);
        const ref = await git.revParse(directory, `refs/heads/${pointer.branch}`);
        await publication.recover(repository, ref);
      }
    });
  if (gitAvailable && options.reconcilePublished) await reconcilePublishedCheckouts();
  // A stop between moving the default branch and moving the published files is finished here.
  if (gitAvailable && options.reconcilePublished)
    for (const repo of new Set(projects().map(project => locationOf(project).repo))) if (existsSync(join(layout.projects, repo, '.git'))) await worktrees.repairBase(repo);
  migrateLegacyPublicationNotices(state);
  await initializePublications();
  for (const projectEntry of projects())
    if (existsSync(projectDir(layout, projectEntry.slug))) {
      await scanner.scan(projectEntry.slug);
      watcher?.add(projectEntry.slug);
    }
  for (const recoveryOutcome of recovery) events.emit('recovery', { outcome: recoveryOutcome.outcome }, { audience: 'all' });
  const repoOf = (slug: string) => locationOf(entry(slug)).repo;
  const projectsIn = (repo: string) =>
    projects()
      .filter(project => locationOf(project).repo === repo)
      .map(project => project.slug);
  const { published, scm, copies } = createWorkspaceWorkingCopies({
    layout,
    cache,
    git,
    gitAvailable,
    scanner,
    state,
    worktrees,
    publication,
    snapshots,
    options,
    repoOf,
    projectsIn,
    entry,
    lock,
    rescanIn,
    events,
    publishing: () => publishing,
  });
  const { dependents, publishing, proposals } = createWorkspacePublishing({
    layout,
    git,
    snapshots,
    projects,
    lock,
    projectsIn,
    repoOf,
    options,
    published,
    worktrees,
    localPublication,
    publication,
    copies: () => copies,
    rescan,
    events,
    entry,
  });
  // A promotion that stopped before its bookkeeping finished is completed here.
  if (gitAvailable) await proposals.recover([...new Set(projects().map(project => locationOf(project).repo))].filter(repo => existsSync(join(layout.projects, repo, '.git'))));
  const unpublished = createUnpublishedWork({
    git,
    gitAvailable,
    worktrees,
    copies,
    state,
    repoOf,
    folderOf: slug => projectPrefix(layout, slug).replace(/\/$/, ''),
  });
  const { importBatch, createProjectFolder, trash, documentSave, saveFile, moveFile } = createWorkspaceFiles({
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
  });
  const registration = createWorkspaceRegistration({
    layout,
    git,
    gitAvailable,
    state,
    events,
    cache,
    scanner,
    watcher,
    journal,
    pointers,
    scm,
    copies: () => copies,
    projects,
    entry,
    lock,
    registrySteps,
    initializePublications,
    notifySuggestions,
    projectsIn,
    createProjectFolder,
  });
  const { cloner, gitIdentity, projectFolders, repositoryProjects, repositoryStatus } = registration;
  return {
    layout,
    state,
    cache,
    events,
    git,
    scm,
    journal,
    gitAvailable,
    recovery,
    migration,
    repositoryStatus,
    published: snapshots,
    dependents,
    ...gitIdentity,
    revertFile: documentSave.revertFile,
    importBatch: importBatch.importBatch,
    loadExample: importBatch.loadExample,
    /** Git availability, per-repository identity (checked now), and start-up reports. */
    async status() {
      const repositories = await repositoryStatus();
      // Without projects there is no repository to check, so Git's global identity decides.
      const identityConfigured = repositories.length ? repositories.every(repository => repository.identityConfigured) : gitAvailable && (await git.identity());
      return {
        gitAvailable,
        identityConfigured,
        repositories,
        dataRoot: layout.root,
        migration,
        recovery,
      };
    },
    /** A repository's project folders, with the manifest as the reader sees it. */
    projectCandidates: (repo: string, reader?: Reader) => repositoryProjects.candidates(repo, reader),
    registerRepositoryProjects: repositoryProjects.register,
    /** Previews and applies moving a project into a folder of its repository. */
    projectFolders,
    /** Takes a project out of the workspace without deleting anything: its folder, history,
     * drafts and view settings stay where they are. */
    /** Takes a subfolder project out of the workspace without deleting anything. */
    removeProject: (slug: string) => repositoryProjects.remove(slug),
    clone: (url: unknown, name: unknown, { owner }: Reader, assign?: AssignProject, credential?: RemoteCredential, sparse: FolderRequest = {}) =>
      cloner.start(url, name, { owner, assign, credential, ...sparse }),
    cancelClone: cloner.cancel,
    lock,
    rescan,
    /** Adopts a validated outside fast-forward as the published snapshot. */
    adopt: (slug: string, reader: Reader, observe?: PublicationObserver) => {
      entry(slug);
      return publishing.adopt(slug, reader, observe);
    },
    /** Fast-forwards the default branch to the person's working copy. */
    publish: (slug: string, reader: Reader) => {
      entry(slug);
      return publishing.publish(slug, reader);
    },
    /** How much of each person's work on the project's repository is not published yet. */
    unpublishedWork: (slug: string) => {
      entry(slug);
      return unpublished.unpublishedWork(slug);
    },
    scmFor: documents.scmFor,
    readScm: documents.readScm,
    pendingScm: documents.pendingScm,
    layoutFor: documents.layoutFor,
    filePath: documents.filePath,
    hasFile: documents.hasFile,
    /** Moves a file to the trash from the place the person edits it in. */
    deleteFile: async (slug: string, path: string, reader: Reader, baseHash?: string) => {
      entry(slug);
      const relativePath = projectPath(path);
      if (relativePath === DEPENDENCY_MANIFEST_PATH) throw new BadRequestError('Use Update dependencies to write the dependency manifest.');
      const check = (at: Place) => guardDeletion(at.layout, slug, relativePath, reader.guard);
      const place = await copies.writePlace(reader, slug, check);
      return trash.deleteFile(slug, path, reader.owner, reader, place.copy, baseHash);
    },
    /** People's copies in use now, with the repository folders watched for each. */
    activeCopies: () => copies.active(),
    /** Releases copies idle longer than the idle period; their files and drafts stay. */
    releaseIdleCopies: () => copies.releaseIdle(),
    worktrees,
    /** Shared proposals: what several people prepare together before it is published. */
    proposals,
    /** The repository folder of a registered project. */
    repoOf,
    project: entry,
    registrySteps,
    indexedFile: documents.indexedFile,
    readFile,
    saveFile,
    validateFile: documentSave.validateFile,
    itemDiffSides: createItemDiffSides({
      git,
      gitAvailable: () => gitAvailable,
      layout,
      snapshots,
      workingLayout: (project, reader) => {
        const place = copies.readPlace(reader, project);
        return !reader.view || place.copy ? place.layout : null;
      },
      ownBranch: reader => {
        const owner = copies.owners().find(candidate => candidate.key === reader.copy?.key);
        return owner ? personalBranch(owner.handle) : null;
      },
    }),
    resolveAddress: grouping.resolveAddress,
    resolvePublishedAddress: grouping.resolvePublishedAddress,
    reconcileAddress: grouping.reconcileAddress,
    saveFiles: documentSave.saveFiles,
    documents: () => documentsFor(LOCAL_READER),
    documentsFor,
    documentIndexFor,
    dependencyCandidateDocuments,
    writeDependencyManifest: documentSave.writeDependencyManifest,
    resolveId,
    preflight,
    trash,
    moveFile,
    importInto: importBatch.importInto,
    exportProject: createWorkspaceExport({ layout, git, gitAvailable, snapshots, copies: () => copies, entry }).exportProject,
    deleteImpact: (slug: string, path: string | undefined, reader: Reader) =>
      reportDeleteImpact({ entry, projects, state, copies, indexedFiles: () => indexedFiles(LOCAL_READER) }, slug, path, reader),
    suggestions,
    /** One person's open suggestion count from a shared unrestricted index. */
    suggestionCount: (reader: Reader, index: IndexedFile[]) => suggestionsFrom(personalIndex(reader, index), reader).length,
    acceptSuggestion,
    rejectSuggestion,
    listProjects: registration.listProjects,
    createProject: registration.createProject,
    renameProject: registration.renameProject,
    saveDocument: documents.saveDocument,
    grouping: grouping.grouping,
    saveGrouping: grouping.saveGrouping,
    close() {
      if (closed) return;
      closed = true;
      events.close();
      watcher?.close();
      copies.close();
      cache.close();
    },
  };
}
export type Workspace = Awaited<ReturnType<typeof openWorkspace>>;
export { PathError };
