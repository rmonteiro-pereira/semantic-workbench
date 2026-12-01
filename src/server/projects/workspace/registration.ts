import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { type Cache } from '../cache';
import { createEvents } from '../events';
import { createGit, GitError } from '../git';
import { createJournal } from '../journal';
import { locationOf, projectDir, repoDir, projectName, type DataLayout } from '../paths';
import { createScanner } from '../scanner';
import { type ProjectEntry } from '../state';
import { createWatcher } from '../watcher';
import { createScm } from '../scm';
import { createPublishedPointers } from '../published-pointer';
import { projectLockKey, type RepositoryFacts } from '../working-copies';
import { prepareLocalCommit } from '../local-publication';
import { createCloner } from '../clone';
import { createRepositoryProjects } from '../repository-projects';
import { createProjectFolders } from '../project-folder';
import { createImportBatch } from './import-batch';
import { createGitIdentity } from './git-identity';
import { MANIFEST_FILE } from '../repositories';
import { type Reader } from '../reader';
import { MergingError } from '../errors';
import type { State } from '../state';
import type { WorkingCopies } from '../working-copies';
import { isDefinitionFile } from './suggestions';

/** Services used by the workspace registration operations. */
type Context = {
  layout: DataLayout;
  git: ReturnType<typeof createGit>;
  gitAvailable: boolean;
  state: State;
  events: ReturnType<typeof createEvents>;
  cache: Cache;
  scanner: ReturnType<typeof createScanner>;
  watcher: ReturnType<typeof createWatcher> | null;
  journal: ReturnType<typeof createJournal>;
  pointers: ReturnType<typeof createPublishedPointers>;
  scm: ReturnType<typeof createScm>;
  copies: () => WorkingCopies;
  projects: () => ProjectEntry[];
  entry: (slug: string) => ProjectEntry;
  lock: <T>(key: string, work: () => Promise<T> | T) => Promise<T>;
  registrySteps: (staging: string, next: ProjectEntry[]) => { from: string; to: string }[];
  initializePublications: () => Promise<void>;
  notifySuggestions: () => void;
  projectsIn: (repo: string) => string[];
  createProjectFolder: ReturnType<typeof createImportBatch>['createProjectFolder'];
};

/** Creates the workspace registration operations over the existing services. */
export function createWorkspaceRegistration(context: Context) {
  const {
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
    copies,
    projects,
    entry,
    lock,
    registrySteps,
    initializePublications,
    notifySuggestions,
    projectsIn,
    createProjectFolder,
  } = context;
  const cloner = createCloner({
    layout,
    git,
    journal,
    projects,
    lock,
    registrySteps,
    scan: async slug => {
      await initializePublications();
      return scanner.scan(slug);
    },
    invalidFiles: slug =>
      cache
        .files(slug)
        .filter(f => f.visible && !f.valid)
        .map(f => f.path),
    definitionCount: slug => cache.files(slug).filter(isDefinitionFile).length,
    added: slug => {
      watcher?.add(slug);
      notifySuggestions();
      events.emit('projects', { added: [slug], removed: [], renamed: [] }, { projects: [slug] });
    },
    emit: (event, owner) => events.emit('clone', event, { audience: 'all', owner }),
    // A manifest's projects are registered at once; otherwise the folders that hold definitions
    // are proposed, and the user confirms them in the browser.
    afterClone: slug => repositoryProjects.adoptClone(slug),
  });
  // Each repository folder under data/projects/ with the projects it holds.
  function repositories() {
    const byRepo = new Map<string, { dir: string; projects: string[] }>();
    for (const project of projects()) {
      const repo = locationOf(project).repo;
      const known = byRepo.get(repo) ?? { dir: repoDir(layout, project.slug), projects: [] };
      known.projects.push(project.slug);
      byRepo.set(repo, known);
    }
    return byRepo;
  }
  const gitIdentity = createGitIdentity({ layout, git, gitAvailable, events, projects, entry, repositories });
  const projectFolders = createProjectFolders({
    prepareCommit: directory => prepareLocalCommit(git, directory),
    layout,
    git,
    journal,
    projects,
    lock,
    projectLockKey: slug => projectLockKey(slug, null),
    registrySteps,
    drafts: slug =>
      state
        .drafts()
        .filter(draft => draft.project === slug)
        .map(draft => draft.path),
    refreshed: async slug => {
      await scm.refresh(slug);
    },
  });
  const repositoryProjects = createRepositoryProjects({
    layout,
    git,
    gitAvailable,
    state,
    projects,
    lock,
    added: async slugs => {
      await initializePublications();
      for (const slug of slugs) {
        await scanner.scan(slug);
        watcher?.add(slug);
      }
      notifySuggestions();
    },
    removed: slugs => {
      for (const slug of slugs) {
        watcher?.remove(slug);
        cache.removeProject(slug);
      }
      notifySuggestions();
    },
    emit: (event, data, tags) => events.emit(event, data, tags),
    withCurrentReaders: (event, tags) => events.withCurrentReaders(event, tags),
    manifestFolder: async (repo, reader, write) => {
      const slug = projectsIn(repo)[0];
      if (!slug || !reader.copy) {
        const directory = join(layout.projects, repo);
        if (write && !reader.view && !reader.copy) await prepareLocalCommit(git, directory);
        return directory;
      }
      const place = write ? await copies().writePlace(reader, slug) : copies().readPlace(reader, slug);
      const dir = repoDir(place.layout, slug);
      // A copy in the middle of a merge cannot commit the manifest, so nothing is written.
      if (write && (await git.merging(dir))) throw new MergingError([]);
      return dir;
    },
    // The manifest must be committed in the copy before the registry follows it.
    manifestSaved: async (dir, reader) => {
      const message = 'Choose the projects of this repository';
      const saved = await git.commitPaths(dir, [MANIFEST_FILE], message, reader.copy?.author);
      if (saved.committed || saved.reason === 'nothing') return;
      if (saved.reason === 'merging') throw new MergingError([]);
      throw new GitError(`The manifest was not committed (${saved.reason}).`);
    },
  });
  // Every repository with whether Git has an identity for it, checked now.
  async function repositoryStatus() {
    if (!gitAvailable) return [];
    const out = [];
    for (const [repo, known] of repositories())
      out.push({
        repo,
        identityConfigured: await git.identity(known.dir),
        projects: known.projects,
      });
    return out;
  }

  return {
    cloner,
    gitIdentity,
    projectFolders,
    repositoryProjects,
    repositoryStatus,
    async listProjects(reader: Reader) {
      const { view } = reader;
      const facts: RepositoryFacts = new Map();
      return Promise.all(
        projects()
          .filter(p => !view || view.readableProjects.has(p.slug))
          .map(async projectEntry => {
            const place = copies().readPlace(reader, projectEntry.slug);
            const cache = place.cache;
            let gitInfo = { branch: '', ahead: 0, behind: 0, changes: 0 };
            if (gitAvailable && existsSync(projectDir(place.layout, projectEntry.slug)))
              try {
                const status = await git.status(repoDir(place.layout, projectEntry.slug));
                gitInfo = {
                  branch: status.branch,
                  ahead: status.ahead,
                  behind: status.behind,
                  changes: status.changes,
                };
              } catch {}
            const location = locationOf(projectEntry);
            const snapshot = gitAvailable ? pointers.get(location.repo) : undefined;
            return {
              published: snapshot?.commit ? { branch: snapshot.branch, commit: snapshot.commit } : null,
              slug: projectEntry.slug,
              name: projectEntry.name,
              origin: projectEntry.origin,
              createdAt: projectEntry.createdAt,
              repo: location.repo,
              // The project's folder inside its repository; empty for the repository itself.
              folder: location.folder === location.repo ? '' : location.folder.slice(location.repo.length + 1),
              ...gitInfo,
              ...(view
                ? {
                    copy: await copies().copyInfo(reader, projectEntry.slug, gitInfo.branch, facts),
                    hiddenFiles: cache.files(projectEntry.slug).filter(f => f.visible && !view.canRead(projectEntry.slug, f.path)).length,
                    changes: cache.files(projectEntry.slug).filter(f => view.canRead(projectEntry.slug, f.path) && f.gitState !== 'clean').length,
                  }
                : {}),
              files: cache
                .files(projectEntry.slug)
                .filter(f => f.visible && (!view || view.canRead(projectEntry.slug, f.path)))
                .map(cachedFile => ({
                  path: cachedFile.path,
                  docType: cachedFile.docType,
                  layout: cachedFile.layout,
                  valid: cachedFile.valid,
                  visible: cachedFile.visible,
                  gitState: cachedFile.gitState,
                  hash: cachedFile.hash,
                })),
            };
          }),
      );
    },
    createProject: (name: unknown) =>
      createProjectFolder(
        projectName(
          name,
          projects().map(p => p.name),
        ),
        'import',
        [],
      ),
    renameProject: (slug: string, name: unknown) =>
      lock('registry', () => {
        const current = projects();
        const projectEntry = entry(slug);
        const value = projectName(
          name,
          current.map(x => x.name),
          projectEntry.name,
        );
        state.writeRegistry(current.map(x => (x.slug === slug ? { ...x, name: value } : x)));
        events.emit('projects', { added: [], removed: [], renamed: [{ slug, name: value }] }, { projects: [slug] });
        return { slug, name: value };
      }),
  };
}
