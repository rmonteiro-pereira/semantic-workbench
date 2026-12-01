/** Opening a glossary term: its file in the Catalog, with the term selected once the file's items are known. */
import { useEffect, useRef, useState } from 'react';
import type { Entity } from '../../shared/core/model';
import { selectionId } from '../graph/selection-addresses';
import type { Doc } from '../projects/api';
import type { GlossaryEntry } from './api';

/** The term waiting to be selected once its file has opened and been read. */
type PendingTerm = { project: string; file: string; address: string };

type OpenDeps = {
  docs: Doc[];
  current: Doc | null;
  entities: Entity[] | undefined;
  openDocument: (doc: Doc) => boolean;
  setTab: (tab: string) => void;
  selectEntity: (id: string) => void;
};

/** The renderer key of a term in its opened file: a structured item by its address, an RDF resource by its IRI, or '' when it is not there. */
export function termEntityId(term: PendingTerm, entities: Entity[]): string {
  if (!term.address.startsWith('sw1:')) return entities.some(entity => entity.id === term.address) ? term.address : '';
  return selectionId({ project: term.project, document: term.file.split('/'), entities }, term.address);
}

/** Whether the open file is the pending term's file. */
function isPendingFile(pending: PendingTerm, current: Doc | null): boolean {
  return current?.project === pending.project && current.path === pending.file;
}

/**
 * Returns the Open action. It answers a sentence when the term's file is no longer in the workspace,
 * for the page to show, and null when the file opened. The pending selection ends when it is made, or
 * when the person leaves the file before its items are read, so it never selects anything later.
 */
export function useGlossaryOpen({ docs, current, entities, openDocument, setTab, selectEntity }: OpenDeps) {
  const [pending, setPending] = useState<PendingTerm | null>(null);
  const reachedFile = useRef(false);
  useEffect(() => {
    if (!pending) return;
    if (!isPendingFile(pending, current)) {
      if (reachedFile.current) setPending(null);
      return;
    }
    reachedFile.current = true;
    if (!entities) return;
    const id = termEntityId(pending, entities);
    if (id) selectEntity(id);
    setPending(null);
  }, [pending, current, entities, selectEntity]);
  return (term: GlossaryEntry): string | null => {
    const doc = docs.find(candidate => candidate.project === term.project && candidate.path === term.file);
    if (!doc) return `${term.file} is no longer in ${term.project}. The glossary will catch up on its next read.`;
    if (!openDocument(doc)) return null;
    reachedFile.current = false;
    setTab('catalog');
    setPending({ project: term.project, file: term.file, address: term.address });
    return null;
  };
}
