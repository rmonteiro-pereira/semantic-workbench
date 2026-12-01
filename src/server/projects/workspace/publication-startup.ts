import { upgradePublications } from '../../auth/operation-execution';
import { trashHistoryChanges } from '../address-migrations';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readJsonFile } from '../atomic';
import { createGit } from '../git';
import { locationOf, projectPrefix, type DataLayout } from '../paths';
import { type ProjectEntry } from '../state';
import { type TrashEntry } from '../trash';
import { restoreTrashedDeletions } from '../published-checkout';
import { createPublication } from '../publication';
import { createPublishedPointers } from '../published-pointer';
import { initializePublishedPointers } from '../published-initialization';
import { createWorktrees } from '../worktrees';
import { log } from '../../observability/log';
import type { State } from '../state';
import type { WorkspaceOptions } from '../workspace';

/** Services used by the workspace publication-startup operations. */
type Context = {
  layout: DataLayout;
  git: ReturnType<typeof createGit>;
  gitAvailable: boolean;
  state: State;
  pointers: ReturnType<typeof createPublishedPointers>;
  publication: ReturnType<typeof createPublication>;
  worktrees: ReturnType<typeof createWorktrees>;
  projects: () => ProjectEntry[];
  options: WorkspaceOptions;
};

/** Creates the workspace publication-startup operations over the existing services. */
export function createWorkspacePublicationStartup(context: Context) {
  const { layout, git, gitAvailable, state, publication, worktrees, projects, options } = context;
  // The repository paths of files that copy-less trash entries hold, per repository folder.
  function trashedPaths(): Map<string, TrashEntry[]> {
    const byRepo = new Map<string, TrashEntry[]>();
    for (const id of readdirSync(layout.trash)) {
      const kept = readJsonFile<TrashEntry>(join(layout.trash, id, 'entry.json'));
      const project = projects().find(item => item.slug === kept?.project);
      if (!kept || kept.kind !== 'file' || kept.copy || !kept.path || !project) continue;
      const repo = locationOf(project).repo;
      const paths = byRepo.get(repo) ?? [];
      paths.push(kept);
      byRepo.set(repo, paths);
    }
    return byRepo;
  }
  async function reconcilePublishedCheckouts() {
    const trashed = trashedPaths();
    for (const repo of new Set(projects().map(project => locationOf(project).repo))) {
      const dir = join(layout.projects, repo);
      if (!existsSync(join(dir, '.git'))) continue;
      const report = options.log ?? ((line: string) => log.info('workspace.reconcile', { detail: line }));
      const entries = trashed.get(repo) ?? [];
      const paths = new Set(entries.map(kept => projectPrefix(layout, kept.project) + kept.path));
      await restoreTrashedDeletions({
        git,
        dir,
        repo,
        trashed: paths,
        log: report,
        historyChanges: restored => restoredHistoryPaths(entries, new Set(restored)),
      });
    }
  }
  async function restoredHistoryPaths(entries: TrashEntry[], restored: ReadonlySet<string>) {
    const byProject = new Map<string, Set<string>>();
    for (const kept of entries) {
      if (!restored.has(projectPrefix(layout, kept.project) + kept.path)) continue;
      const records = byProject.get(kept.project) ?? new Set<string>();
      records.add(`d-${kept.entryId}-0`);
      byProject.set(kept.project, records);
    }
    return (await Promise.all([...byProject].map(([project, records]) => trashHistoryChanges(git, layout, project, records)))).flat();
  }
  const initializedRepositories = new Set<string>();
  async function initializePublications() {
    if (!gitAvailable) return;
    const repositories = [...new Set(projects().map(project => locationOf(project).repo))].filter(repository => !initializedRepositories.has(repository));
    if (!repositories.length) return;
    await upgradePublications(() =>
      initializePublishedPointers({
        repositories,
        git,
        layout,
        state,
        publication,
        serverMode: options.reconcilePublished === true,
        defaultBranch: repository => worktrees.defaultBranch(repository),
      }),
    );
    for (const repository of repositories) initializedRepositories.add(repository);
  }

  return { reconcilePublishedCheckouts, initializePublications };
}
