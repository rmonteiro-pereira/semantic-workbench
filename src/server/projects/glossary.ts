import { formatAddress, resolveAddress } from '../../shared/core/item-address';
import { BadRequestError } from './errors';
import { glossaryPosition, listGlossary, searchGlossary, type IndexedTerm } from './glossary-index';
import type { Reader } from './reader';
import type { Workspace } from './workspace';

/** Selects a glossary page after an item in a specific version of a readable file. */
export type GlossaryCursor = [project: string, file: string, hash: string, ordinal: number];

type GlossaryWorkspace = Pick<Workspace, 'cache' | 'state' | 'documentIndexFor'>;

function publicTerm({ project, file, kind, name, definition, status, address }: IndexedTerm) {
  if (typeof address === 'string') return { project, file, kind, name, definition, status, address };
  const resolved = resolveAddress(address, { grammar: 1, form: 'absolute', project, document: file.split('/'), chain: [] });
  return { project, file, kind, name, definition, status, address: formatAddress(resolved.ok ? resolved.address : address) };
}

/** Reads glossary terms from precisely the files available in the reader's current view. */
export function createGlossary(workspace: GlossaryWorkspace, reader: Reader, project?: string) {
  const projects = workspace.state.registry().projects.filter(entry => entry.slug === project || project === undefined);
  const files = projects.flatMap(({ slug }) => {
    if (reader.view && !reader.view.readableProjects.has(slug)) return [];
    return workspace.documentIndexFor(slug, reader);
  });
  const db = workspace.cache.db;
  return {
    search(query: string, limit: number) {
      return { terms: searchGlossary(db, files, query, limit).map(publicTerm) };
    },
    list(limit: number, cursor?: GlossaryCursor) {
      const cursorFile = cursor && files.find(file => file.project === cursor[0] && file.path === cursor[1] && file.hash === cursor[2]);
      const after = cursor && cursorFile ? glossaryPosition(db, cursorFile, cursor[3]) : undefined;
      if (cursor && !after) throw new BadRequestError('Invalid or expired glossary cursor.');
      const page = listGlossary(db, files, limit + 1, after);
      const terms = page.slice(0, limit);
      const last = terms.at(-1);
      const next: GlossaryCursor | null = last && page.length > limit ? [last.project, last.file, last.hash, last.ordinal] : null;
      return { terms: terms.map(publicTerm), next };
    },
  };
}
