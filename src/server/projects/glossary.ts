import { formatAddress, resolveAddress } from '../../shared/core/item-address';
import { BadRequestError } from './errors';
import { glossaryOverview, glossaryPosition, letterPosition, listGlossary, searchGlossary, type GlossaryFilter, type IndexedTerm } from './glossary-index';
import type { Reader } from './reader';
import type { Workspace } from './workspace';

/** Selects a glossary page after an item in a specific version of a readable file. */
export type GlossaryCursor = [project: string, file: string, hash: string, ordinal: number];

type GlossaryWorkspace = Pick<Workspace, 'cache' | 'state' | 'documentIndexFor'>;

function publicTerm({ project, file, kind, name, definition, status, labels, synonyms, address }: IndexedTerm) {
  const shown = { project, file, kind, name, definition, status, labels, synonyms };
  if (typeof address === 'string') return { ...shown, address };
  const resolved = resolveAddress(address, { grammar: 1, form: 'absolute', project, document: file.split('/'), chain: [] });
  return { ...shown, address: formatAddress(resolved.ok ? resolved.address : address) };
}

/** Where an alphabetical page starts: after a cursor, at a letter, or at the beginning. */
export type GlossaryStart = { cursor?: GlossaryCursor; letter?: string };

/** Reads glossary terms from precisely the files available in the reader's current view. */
export function createGlossary(workspace: GlossaryWorkspace, reader: Reader, project?: string) {
  const projects = workspace.state.registry().projects.filter(entry => entry.slug === project || project === undefined);
  const files = projects.flatMap(({ slug }) => {
    if (reader.view && !reader.view.readableProjects.has(slug)) return [];
    return workspace.documentIndexFor(slug, reader);
  });
  const db = workspace.cache.db;
  return {
    search(query: string, limit: number, filter: GlossaryFilter = {}) {
      return { terms: searchGlossary(db, files, query, limit, filter).map(publicTerm) };
    },
    list(limit: number, start: GlossaryStart = {}, filter: GlossaryFilter = {}) {
      const { cursor, letter } = start;
      const cursorFile = cursor && files.find(file => file.project === cursor[0] && file.path === cursor[1] && file.hash === cursor[2]);
      const afterCursor = cursor && cursorFile ? glossaryPosition(db, cursorFile, cursor[3]) : undefined;
      if (cursor && !afterCursor) throw new BadRequestError('Invalid or expired glossary cursor.');
      const after = afterCursor ?? (letter ? letterPosition(letter) : undefined);
      const page = listGlossary(db, files, limit + 1, after, filter);
      const terms = page.slice(0, limit);
      const last = terms.at(-1);
      const next: GlossaryCursor | null = last && page.length > limit ? [last.project, last.file, last.hash, last.ordinal] : null;
      return { terms: terms.map(publicTerm), next };
    },
    overview(filter: GlossaryFilter = {}) {
      return glossaryOverview(db, files, filter);
    },
  };
}
