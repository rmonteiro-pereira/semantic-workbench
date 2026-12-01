import { ADDRESS_HISTORY_FILE } from '../address-migrations';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { posix } from 'node:path';
import { decode, sha256 } from '../atomic';
import { indexedFile, projectFile, projectPath } from '../paths';
import { indexBytes } from '../scanner';
import { type ProjectEntry } from '../state';
import { type Place } from '../working-copies';
import { createImportBatch, freeReadableName, preflight } from './import-batch';
import { createDocumentSave } from './document-save';
import { LOCAL_READER, type Reader } from '../reader';
import { BadRequestError, HiddenResourceError } from '../errors';
import { OccupiedError } from '../errors';
import { StaleError, NotFoundError } from '../errors';
import type { WorkingCopies } from '../working-copies';
import type { State } from '../state';

/** Derives a numeric revision from a content hash for legacy document clients. */
export const revisionOf = (hash: string) => parseInt(hash.slice(0, 12), 16) + 1;

/** Services used by the workspace documents operations. */
type Context = {
  projects: () => ProjectEntry[];
  entry: (slug: string) => ProjectEntry;
  state: State;
  copies: () => WorkingCopies;
  repoOf: (slug: string) => string;
  published: () => Place;
  createProjectFolder: ReturnType<typeof createImportBatch>['createProjectFolder'];
  saveFile: ReturnType<typeof createDocumentSave>['saveFile'];
};

/** Creates the workspace documents operations over the existing services. */
export function createWorkspaceDocuments(context: Context) {
  const { projects, entry, state, copies, repoOf, published, createProjectFolder, saveFile } = context;
  function readFile(slug: string, path: string, reader: Reader = LOCAL_READER) {
    entry(slug);
    if (posix.basename(path).toLowerCase() === ADDRESS_HISTORY_FILE) throw new NotFoundError('File not found.');
    const place = copies().readPlace(reader, slug);
    const file = projectFile(place.layout, slug, path);
    let bytes: Uint8Array;
    try {
      bytes = readFileSync(file);
    } catch {
      throw new NotFoundError('File not found.');
    }
    const relativePath = projectPath(path);
    const hash = sha256(bytes);
    const cached = place.cache.file(slug, relativePath);
    return {
      path: relativePath,
      source: decode(bytes),
      hash,
      docType: cached?.docType ?? 'unknown',
      valid: cached?.valid ?? false,
      findings: cached && cached.hash === hash ? place.cache.findings(slug, relativePath) : indexBytes(slug, relativePath, bytes).findings,
    };
  }
  // Legacy clients accept both `<project>/<path>` IDs and IDs from the old database.
  function resolveId(id: string) {
    const legacy = state.legacyIds().ids[id];
    if (legacy) return legacy;
    const slash = id.indexOf('/');
    if (slash < 1) throw new NotFoundError('Document not found.');
    return { project: id.slice(0, slash), path: id.slice(slash + 1) };
  }
  function documentsAtPlace(project: string, place: Place, visible: (path: string) => boolean) {
    return place.cache
      .files(project)
      .filter(file => file.visible && visible(file.path))
      .flatMap(cachedFile => {
        let bytes: Buffer;
        try {
          bytes = readFileSync(indexedFile(place.layout, project, cachedFile.path));
        } catch {
          return [];
        }
        return [
          {
            id: `${project}/${cachedFile.path}`,
            filename: posix.basename(cachedFile.path),
            source: decode(bytes),
            revision: revisionOf(cachedFile.hash),
            hash: sha256(bytes),
            project,
            path: cachedFile.path,
            updated: cachedFile.indexedAt,
          },
        ];
      });
  }
  function documentsFor(reader: Reader) {
    return projects().flatMap(project => {
      return documentsAtPlace(project.slug, copies().readPlace(reader, project.slug), path => !reader.view || reader.view.canRead(project.slug, path));
    });
  }
  /**
   * The files of one project the reader may open, without their text. A project that is missing and
   * one the reader may not see answer alike.
   */
  function documentIndexFor(slug: string, reader: Reader) {
    const { view } = reader;
    if (!projects().some(projectEntry => projectEntry.slug === slug) || (view && !view.readableProjects.has(slug))) throw new NotFoundError('Project not found.');
    const place = copies().readPlace(reader, slug);
    return place.cache
      .files(slug)
      .filter(f => f.visible && (!view || view.canRead(slug, f.path)))
      .flatMap(cachedFile => {
        try {
          const size = statSync(indexedFile(place.layout, slug, cachedFile.path)).size;
          return [{ project: slug, path: cachedFile.path, hash: cachedFile.hash, docType: cachedFile.docType, size, updated: cachedFile.indexedAt }];
        } catch {
          return [];
        }
      });
  }

  function dependencyCandidateDocuments(consumer: string, provider: string, reader: Reader) {
    if (repoOf(consumer) !== repoOf(provider) || (reader.view && !reader.view.readableProjects.has(provider))) return [];
    return documentsAtPlace(provider, copies().pendingWritePlace(reader, consumer), path => consumer !== provider || !reader.view || reader.view.canRead(provider, path));
  }

  return {
    readFile,
    resolveId,
    documentsFor,
    documentIndexFor,
    dependencyCandidateDocuments,
    /** Source Control of the copy a person works in, created on first use; published otherwise. */
    scmFor: async (slug: string, reader: Reader) => {
      entry(slug);
      return (await copies().writePlace(reader, slug)).scm;
    },
    /** Source Control of the place a request reads, without creating a copy. */
    readScm: (slug: string, reader: Reader) => {
      entry(slug);
      return copies().readPlace(reader, slug).scm;
    },
    /** Source Control of the place a change would run in, without creating a copy. */
    pendingScm: (slug: string, reader: Reader) => {
      entry(slug);
      return copies().pendingWritePlace(reader, slug).scm;
    },
    /** The folders a reader's saved files live in: their working copy, or the shared project folders. */
    layoutFor: (slug: string, reader: Reader) => {
      entry(slug);
      return copies().readPlace(reader, slug).layout;
    },
    /** The file a request reads, in the person's copy when they have one. */
    filePath: (slug: string, path: string, reader: Reader) => projectFile(copies().readPlace(reader, slug).layout, slug, path),
    /**
     * Whether a draft may belong to the path: a file the person's place holds on disk or in its
     * index. A case variant of an existing name is refused.
     */
    hasFile: (slug: string, path: string, reader: Reader) => {
      entry(slug);
      const place = copies().readPlace(reader, slug);
      const relative = projectPath(path);
      return existsSync(projectFile(place.layout, slug, relative)) || place.cache.file(slug, relative) !== null;
    },
    /** Looks up a definition in the caller's current working-copy index without opening the file. */
    indexedFile: (slug: string, path: string, reader: Reader) => copies().readPlace(reader, slug).cache.file(slug, path),
    // Facade save: new documents go to the "Ungrouped" project; existing ones need their base
    // version. A new document is saved under a free name, which authorizeTargets judges first.
    async saveDocument(
      filename: string,
      source: string,
      reader: Reader,
      id?: string,
      version?: { revision?: number; baseHash?: string },
      authorizeTargets?: (targets: { project: string; path: string }[]) => void,
    ) {
      const { view } = reader;
      if (id === undefined) {
        let target = projects().find(p => p.slug === 'ungrouped');
        const path = projectPath(filename);
        preflight([{ path, source }]);
        if (target && view && !view.readableProjects.has(target.slug)) throw new OccupiedError('The target is unavailable.', {});
        // A project that does not exist yet holds no file, so the requested name is free.
        const place = target ? copies().readPlace(reader, target.slug) : published();
        const free = target ? freeReadableName(place, target.slug, path, view) : path;
        if (free === null) throw new OccupiedError('The target is unavailable.', {});
        const authorizeIn = (slug: string) => authorizeTargets?.([{ project: slug, path: free }]);
        if (target) authorizeIn(target.slug);
        else target = await createProjectFolder('Ungrouped', 'import', [], 'ungrouped', authorizeIn);
        await saveFile(target.slug, free, { baseHash: null, source }, reader);
        return documentsFor(reader).find(d => d.project === target!.slug && d.path === free)!;
      }
      const ref = resolveId(id);
      if (view && !view.canRead(ref.project, ref.path)) throw new HiddenResourceError();
      if (posix.basename(ref.path) !== filename) throw new BadRequestError('Renaming through the documents API is not supported.');
      let current: string | null = null;
      const place = copies().readPlace(reader, ref.project);
      try {
        current = sha256(readFileSync(projectFile(place.layout, ref.project, ref.path)));
      } catch {
        throw new NotFoundError('Document not found.');
      }
      const base = version?.baseHash ?? (version?.revision !== undefined && version.revision === revisionOf(current) ? current : undefined);
      if (base === undefined) throw new StaleError(current, null);
      await saveFile(ref.project, ref.path, { baseHash: base, source }, reader);
      return documentsFor(reader).find(d => d.project === ref.project && d.path === ref.path)!;
    },
  };
}
