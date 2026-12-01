import { DEPENDENCY_MANIFEST_PATH } from '../../../shared/tessera/dependency-manifest';
import { readFileSync } from 'node:fs';
import { decode } from '../atomic';
import { indexedFile } from '../paths';
import { type ProjectEntry } from '../state';
import { type Place } from '../working-copies';
import { createFileMove } from './file-move';
import { LOCAL_READER, type Reader } from '../reader';
import { factsOf, inferSuggestions, type FileFacts, type IndexedFile } from '../suggestions';
import { NotFoundError } from '../errors';
import type { State } from '../state';
import type { WorkingCopies } from '../working-copies';

/** A definition file is one the person sees as a definition: visible, and not a .gitignore. */
export function isDefinitionFile(file: { visible: boolean; docType: string; path: string }) {
  return file.visible && file.docType !== 'gitignore' && file.path !== DEPENDENCY_MANIFEST_PATH;
}

/** Services used by the workspace suggestions operations. */
type Context = {
  projects: () => ProjectEntry[];
  state: State;
  copies: () => WorkingCopies;
  published: () => Place;
  notifySuggestions: () => void;
  moveFile: ReturnType<typeof createFileMove>['moveFile'];
};

/** Creates the workspace suggestions operations over the existing services. */
export function createWorkspaceSuggestions(context: Context) {
  const { projects, state, copies, published, notifySuggestions, moveFile } = context;
  // Grouping suggestions are derived from file facts, memoized by content hash.
  const facts = new Map<string, FileFacts>();
  // `filesOf` picks whose files a project is indexed from: the published state by default.
  function indexedFiles({ view }: Reader, filesOf: (slug: string) => Pick<Place, 'cache' | 'layout'> = () => published()): IndexedFile[] {
    return projects().flatMap(projectEntry => {
      const files = filesOf(projectEntry.slug);
      return files.cache
        .files(projectEntry.slug)
        .filter(f => isDefinitionFile(f) && (!view || view.canRead(projectEntry.slug, f.path)))
        .flatMap(cachedFile => {
          let fx = facts.get(cachedFile.hash);
          if (!fx) {
            try {
              const bytes = readFileSync(indexedFile(files.layout, projectEntry.slug, cachedFile.path));
              fx = factsOf(decode(bytes), cachedFile.path);
            } catch {
              return [];
            }
            facts.set(cachedFile.hash, fx);
          }
          return [{ project: projectEntry.slug, path: cachedFile.path, hash: cachedFile.hash, facts: fx }];
        });
    });
  }
  // Suggestions follow reads: a person's own copy where they edit, the published state elsewhere.
  // The shared index serves everyone who has no copy.
  function personalIndex(reader: Reader, shared: IndexedFile[]) {
    if (!reader.copy) return shared;
    const filesOf = (slug: string) => copies().filesFor(reader, slug);
    if (projects().every(p => filesOf(p.slug) === published())) return shared;
    return indexedFiles(LOCAL_READER, filesOf);
  }
  // Infers from an unrestricted index narrowed to what the reader can open, so one index can
  // serve every person in a refresh round.
  function suggestionsFrom(index: IndexedFile[], reader: Reader) {
    const { view, owner } = reader;
    const personal = owner ? state.forOwner(owner) : state;
    const rejected = new Set(personal.suggestions().rejected.map(r => `${r.hash}:${r.target}`));
    return inferSuggestions(
      view ? index.filter(file => view.canRead(file.project, file.path)) : index,
      rejected,
      projects()
        .filter(p => !view || view.readableProjects.has(p.slug))
        .map(p => p.slug),
    );
  }
  function suggestions(reader: Reader) {
    return suggestionsFrom(personalIndex(reader, indexedFiles(LOCAL_READER)), reader);
  }
  async function acceptSuggestion(id: string, reader: Reader) {
    const suggestion = suggestions(reader).find(x => x.id === id);
    if (!suggestion) throw new NotFoundError('Suggestion not found or no longer valid.');
    const moved = await moveFile(suggestion.file.project, suggestion.file.path, suggestion.targetProject, undefined, true, reader);
    notifySuggestions();
    return moved;
  }
  function rejectSuggestion(id: string, reader: Reader) {
    const { owner } = reader;
    const personal = owner ? state.forOwner(owner) : state;
    const suggestion = suggestions(reader).find(x => x.id === id);
    if (!suggestion) throw new NotFoundError('Suggestion not found or no longer valid.');
    const current = personal.suggestions().rejected;
    personal.writeSuggestions([
      ...current,
      {
        hash: suggestion.file.hash,
        target: suggestion.targetProject,
        project: suggestion.file.project,
        path: suggestion.file.path,
        rejectedAt: new Date().toISOString(),
      },
    ]);
    notifySuggestions();
  }

  return { indexedFiles, suggestionsFrom, personalIndex, suggestions, acceptSuggestion, rejectSuggestion };
}
