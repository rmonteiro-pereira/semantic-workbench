import { type Cache } from '../cache';
import { createEvents, type EventTags } from '../events';
import { createGit } from '../git';
import { repoDir, type DataLayout } from '../paths';
import { createScanner } from '../scanner';
import { type ProjectEntry } from '../state';
import { createScm } from '../scm';
import { scmPublishedStatus } from '../scm-published';
import { createPublication } from '../publication';
import { createPublishedSnapshots } from '../published-snapshot';
import { createWorktrees } from '../worktrees';
import { copyScmHooks, createWorkingCopies, projectLockKey, type Place } from '../working-copies';
import { createPublishing } from '../publishing';
import { LOCAL_AUTHORING_BRANCH, prepareLocalCommit } from '../local-publication';
import type { State } from '../state';
import type { WorkspaceOptions } from '../workspace';

/** Services used by the workspace working-copies operations. */
type Context = {
  layout: DataLayout;
  cache: Cache;
  git: ReturnType<typeof createGit>;
  gitAvailable: boolean;
  scanner: ReturnType<typeof createScanner>;
  state: State;
  worktrees: ReturnType<typeof createWorktrees>;
  publication: ReturnType<typeof createPublication>;
  snapshots: ReturnType<typeof createPublishedSnapshots>;
  options: WorkspaceOptions;
  repoOf: (slug: string) => string;
  projectsIn: (repo: string) => string[];
  entry: (slug: string) => ProjectEntry;
  lock: <T>(key: string, work: () => Promise<T> | T) => Promise<T>;
  rescanIn: (place: Pick<Place, 'scanner' | 'tags'>, slug: string) => ReturnType<ReturnType<typeof createScanner>['scan']>;
  events: ReturnType<typeof createEvents>;
  publishing: () => ReturnType<typeof createPublishing>;
};

/** Creates the workspace working-copies operations over the existing services. */
export function createWorkspaceWorkingCopies(context: Context) {
  const { layout, cache, git, gitAvailable, scanner, state, worktrees, publication, snapshots, options, repoOf, projectsIn, entry, lock, rescanIn, events, publishing } = context;
  // Source Control over one place. In a person's copy only their own drafts block a switch or
  // pull, and a branch another copy holds is refused.
  function scmIn(place: Omit<Place, 'scm'>) {
    const drafts = place.copy ? state.ownerState(place.copy) : state;
    const own = place.copy;
    return createScm({
      layout: place.layout,
      git,
      gitAvailable,
      siblings: slug => projectsIn(repoOf(slug)),
      withProjectLock: (slug, work) => lock(projectLockKey(slug, place.copy), work),
      project: slug => entry(slug),
      drafts: slug =>
        drafts
          .drafts()
          .filter(d => d.project === slug)
          .map(d => d.path),
      rescan: slug => rescanIn(place, slug),
      emit: (e, d, tags) => events.emit(e, d, place.tags(tags)),
      defaultBranch: slug => worktrees.defaultBranch(repoOf(slug)),
      publishedPosition: slug => publication.pointer(repoOf(slug)),
      beforeCommit: !own && !options.reconcilePublished ? slug => prepareLocalCommit(git, repoDir(place.layout, slug)) : undefined,
      isReadableRevision: (slug, revision, head) => snapshots.isReadableRevision(revision, head, repoOf(slug)),
      publishedStatus: (slug, reader) => scmPublishedStatus({ git, snapshots, state }, repoOf(slug), slug, repoDir(place.layout, slug), reader),
      ...(own
        ? copyScmHooks(own, {
            worktrees,
            repoOf,
            owners: () => copies.owners(),
            followRemote: (slug, remote, follow) => publishing().followRemote(slug, remote, follow),
          })
        : { untrackedPull: async (slug, branch) => (branch === LOCAL_AUTHORING_BRANCH ? worktrees.defaultBranch(repoOf(slug)) : null) }),
    });
  }
  const publishedBase = { copy: null, layout, cache, scanner, tags: (tags: EventTags) => tags };
  const published: Place = { ...publishedBase, scm: scmIn(publishedBase) };
  const scm = published.scm;
  const copies = createWorkingCopies({
    layout,
    cache,
    git,
    gitAvailable,
    worktrees,
    state,
    published,
    repoOf,
    projectsIn,
    scmFor: scmIn,
    rescan: (place, slug) => rescanIn(place, slug),
    watch: !!options.watch,
    debounceMs: options.debounceMs,
    rescanMs: options.rescanMs,
    now: options.now ?? Date.now,
    idleMs: options.copyIdleMs,
  });

  return { publishedBase, published, scm, copies };
}
