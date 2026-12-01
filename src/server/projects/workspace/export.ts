import { join } from 'node:path';
import { createGit } from '../git';
import { type DataLayout } from '../paths';
import { walk } from '../scanner';
import { planProjectExport, type ExportOptions } from '../project-export';
import { type ProjectEntry } from '../state';
import { createPublishedSnapshots } from '../published-snapshot';
import { type Reader } from '../reader';
import { SnapshotUnavailableError } from '../errors';
import type { WorkingCopies } from '../working-copies';

/** Services used by the workspace export operations. */
type Context = {
  layout: DataLayout;
  git: ReturnType<typeof createGit>;
  gitAvailable: boolean;
  snapshots: ReturnType<typeof createPublishedSnapshots>;
  copies: () => WorkingCopies;
  entry: (slug: string) => ProjectEntry;
};

/** Creates the workspace export operations over the existing services. */
export function createWorkspaceExport(context: Context) {
  const { layout, git, gitAvailable, snapshots, copies, entry } = context;

  return {
    /**
     * Plans the zip export of a project's files as the reader sees them, or throws before
     * anything is sent when the project is too large or the history may not be exported.
     */
    exportProject: (slug: string, reader: Reader, options: ExportOptions, maxBytes: number) => {
      entry(slug);
      const place = copies().readPlace(reader, slug);
      const deps = {
        layout: place.layout,
        git,
        gitAvailable,
        scratchDir: join(layout.state, 'exports'),
        maxBytes,
        listPaths: (dir: string) => (gitAvailable ? git.lsFiles(dir) : walk(dir)),
      };
      if (options.source === 'published') {
        return snapshots.withPin(pin =>
          planProjectExport(
            {
              ...deps,
              listPaths: () => snapshots.filePaths(pin, slug),
              readEntry: async path => {
                const bytes = await snapshots.fileBytes(pin, slug, path);
                if (!bytes) throw new SnapshotUnavailableError('unavailable');
                return { name: path, size: bytes.length, read: () => bytes };
              },
            },
            slug,
            reader,
            options,
          ),
        );
      }
      return planProjectExport(deps, slug, reader, options);
    },
  };
}
