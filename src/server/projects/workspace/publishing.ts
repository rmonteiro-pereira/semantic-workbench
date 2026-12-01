import { createDependentsRegistry } from '../../mesh/dependents-registry';
import { createEvents } from '../events';
import { createGit } from '../git';
import { type DataLayout } from '../paths';
import { createScanner } from '../scanner';
import { type ProjectEntry } from '../state';
import { createPublication } from '../publication';
import { createPublishedSnapshots } from '../published-snapshot';
import { createWorktrees } from '../worktrees';
import { type Place } from '../working-copies';
import { createPublishing } from '../publishing';
import { createLocalPublication } from '../local-publication';
import { judgePublish } from '../publishing';
import { createWorkspaceProposals } from './proposals';
import type { WorkingCopies } from '../working-copies';
import type { Reader } from '../reader';
import type { WorkspaceOptions } from '../workspace';

/** Services used by the workspace publishing operations. */
type Context = {
  layout: DataLayout;
  git: ReturnType<typeof createGit>;
  snapshots: ReturnType<typeof createPublishedSnapshots>;
  projects: () => ProjectEntry[];
  lock: <T>(key: string, work: () => Promise<T> | T) => Promise<T>;
  projectsIn: (repo: string) => string[];
  repoOf: (slug: string) => string;
  options: WorkspaceOptions;
  published: Place;
  worktrees: ReturnType<typeof createWorktrees>;
  localPublication: ReturnType<typeof createLocalPublication>;
  publication: ReturnType<typeof createPublication>;
  copies: () => WorkingCopies;
  rescan: (slug: string) => ReturnType<ReturnType<typeof createScanner>['scan']>;
  events: ReturnType<typeof createEvents>;
  entry: (slug: string) => ProjectEntry;
};

/** Creates the workspace publishing operations over the existing services. */
export function createWorkspacePublishing(context: Context) {
  const { layout, git, snapshots, projects, lock, projectsIn, repoOf, options, published, worktrees, localPublication, publication, copies, rescan, events, entry } = context;
  const dependents = createDependentsRegistry(layout.mesh, snapshots, projects, lock);
  let proposals: ReturnType<typeof createWorkspaceProposals>;
  const meshPublishing = {
    snapshots,
    reviewPublication: (repository: string, reader: Reader, previous: string | null, next: string) => proposals.requirePublicationReviews(repository, reader, previous, next),
    projectsIn,
    repoOf,
    repositoryOf: (project: string) => (projects().some(entry => entry.slug === project) ? repoOf(project) : null),
  };
  const publishing = createPublishing({
    ...meshPublishing,
    publicationChanged: dependents.invalidate,
    adopt: async (slug, reader, observe) => {
      const repository = repoOf(slug);
      const server = options.reconcilePublished || Boolean(reader.view);
      const guard = judgePublish(meshPublishing, published, slug, reader);
      if (server) return worktrees.adopt(repository, guard, observe);
      return localPublication.adopt(repository, await worktrees.defaultBranch(repository), guard, observe);
    },
    localPublish: async (slug, reader) => localPublication.publishLocal(repoOf(slug), await worktrees.defaultBranch(repoOf(slug)), judgePublish(meshPublishing, published, slug, reader)),
    worktrees,
    copies: copies(),
    published,
    rescan,
    emit: (e, d, tags) => events.emit(e, d, tags),
  });
  proposals = createWorkspaceProposals({
    layout,
    git,
    worktrees,
    publication,
    publishing,
    published,
    copies: copies(),
    events,
    entry,
    repoOf,
    projectsIn,
    publicationDependencies: meshPublishing,
    now: options.now ?? Date.now,
  });

  return { dependents, publishing, proposals };
}
