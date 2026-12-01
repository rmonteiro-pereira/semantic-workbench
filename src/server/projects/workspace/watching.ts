import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createEvents } from '../events';
import { createGit } from '../git';
import { locationOf, projectDir, type DataLayout } from '../paths';
import { createScanner } from '../scanner';
import { type ProjectEntry } from '../state';
import { createWatcher } from '../watcher';
import { createPublishedSnapshots } from '../published-snapshot';
import { type Place } from '../working-copies';
import type { WorkspaceOptions } from '../workspace';

/** Services used by the workspace watching operations. */
type Context = {
  layout: DataLayout;
  options: WorkspaceOptions;
  git: ReturnType<typeof createGit>;
  gitAvailable: boolean;
  snapshots: ReturnType<typeof createPublishedSnapshots>;
  scanner: ReturnType<typeof createScanner>;
  events: ReturnType<typeof createEvents>;
  projects: () => ProjectEntry[];
  entry: (slug: string) => ProjectEntry;
  notifySuggestions: () => void;
  closed: () => boolean;
};

/** Creates the workspace watching operations over the existing services. */
export function createWorkspaceWatching(context: Context) {
  const { layout, options, git, gitAvailable, snapshots, scanner, events, projects, entry, notifySuggestions, closed } = context;
  // Rescans one project of a place; events about a person's copy reach only that person.
  async function rescanIn(place: Pick<Place, 'scanner' | 'tags'>, slug: string) {
    const scan = await place.scanner.scan(slug);
    if (scan.changed.length || scan.removed.length) {
      events.emit(
        'files',
        scan,
        place.tags({
          projects: [slug],
          paths: [...scan.changed, ...scan.removed].map(path => ({ project: slug, path })),
        }),
      );
      notifySuggestions();
    }
    return scan;
  }
  const rescan = (slug: string) => rescanIn({ scanner, tags: tags => tags }, slug);
  // Every project of a repository notices a change under .git; the browser hears of it once.
  const pendingGitEvents = new Set<string>();
  function announceGitChange(slug: string) {
    const repo = locationOf(entry(slug)).repo;
    snapshots.invalidateStatus(repo);
    if (pendingGitEvents.has(repo)) return;
    pendingGitEvents.add(repo);
    setTimeout(async () => {
      pendingGitEvents.delete(repo);
      if (closed()) return;
      const projectsInRepo = projects()
        .filter(project => locationOf(project).repo === repo)
        .map(project => project.slug);
      try {
        await snapshots.status(repo);
        const status = await git.status(join(layout.projects, repo));
        events.emit(
          'git',
          {
            project: slug,
            repo,
            projects: projectsInRepo,
            branch: status.branch,
            ahead: status.ahead,
            behind: status.behind,
            changes: status.changes,
            altered: [],
          },
          { projects: projectsInRepo },
        );
      } catch {
        // The repository went away meanwhile; the next scan reports what is left.
      }
    }, options.debounceMs ?? 0);
  }
  function startWatcher() {
    return options.watch
      ? createWatcher(layout, {
          debounceMs: options.debounceMs,
          rescanMs: options.rescanMs,
          onChange: async (slug, gitChanged) => {
            if (!projects().some(p => p.slug === slug) || !existsSync(projectDir(layout, slug))) return;
            await rescan(slug);
            if (gitChanged && gitAvailable) announceGitChange(slug);
          },
          all: () => projects().map(p => p.slug),
          locate: slug => locationOf(entry(slug)),
        })
      : null;
  }

  return { rescanIn, rescan, startWatcher };
}
