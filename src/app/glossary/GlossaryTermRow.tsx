/** One glossary term: its name, kind and status, its definition, the other names it goes by, and where it lives. */
import React from 'react';
import type { GlossaryEntry } from './api';
import { highlightPieces } from './search-text';

type Props = {
  term: GlossaryEntry;
  /** The folded search words to mark, or none in the A to Z list. */
  words: readonly string[];
  exact: boolean;
  /** Whether the term's project publishes an interface. */
  fromProvider: boolean;
  onOpen: (term: GlossaryEntry) => void;
};

/** The governance statuses with their own chip colour; any other stored value shows as a plain chip. */
const STATUS_WORDS: Record<string, string> = { approved: 'Approved', proposed: 'Proposed', deprecated: 'Deprecated', draft: 'Draft' };

/** A kind as people read it: the stored word with a capital letter. */
export function kindLabel(kind: string): string {
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}

/** A status as people read it. */
export function statusWord(status: string): string {
  return STATUS_WORDS[status] ?? kindLabel(status);
}

function Marked({ text, words }: { text: string; words: readonly string[] }) {
  return <>{highlightPieces(text, words).map((piece, index) => (piece.matched ? <mark key={index}>{piece.text}</mark> : <React.Fragment key={index}>{piece.text}</React.Fragment>))}</>;
}

/** The labels and synonyms, each marked, separated by commas. */
function OtherNames({ names, words }: { names: string[]; words: readonly string[] }) {
  return (
    <div className="glossary-also">
      Also called:{' '}
      {names.map((name, index) => (
        <React.Fragment key={name}>
          {index > 0 && ', '}
          <Marked text={name} words={words} />
        </React.Fragment>
      ))}
    </div>
  );
}

/** Renders one term with an Open button that opens its file at the item. */
export function GlossaryTermRow({ term, words, exact, fromProvider, onOpen }: Props) {
  const otherNames = [...term.labels, ...term.synonyms];
  return (
    <li className="glossary-term">
      <div className="glossary-term-head">
        <span className="glossary-term-name">
          <Marked text={term.name} words={words} />
        </span>
        {exact && <span className="glossary-chip exact">Exact name</span>}
        <span className="glossary-chip">{kindLabel(term.kind)}</span>
        {term.status && <span className={`glossary-chip status-${term.status}`}>{statusWord(term.status)}</span>}
      </div>
      <p className="glossary-definition">{term.definition ? <Marked text={term.definition} words={words} /> : <em>No definition yet.</em>}</p>
      {otherNames.length > 0 && <OtherNames names={otherNames} words={words} />}
      <div className="glossary-where">
        <span>{term.project}</span>
        <span aria-hidden="true">·</span>
        <span>{term.file}</span>
        {fromProvider && (
          <>
            <span aria-hidden="true">·</span>
            <span>from mesh provider</span>
          </>
        )}
      </div>
      <button type="button" className="glossary-open" aria-label={`Open ${term.name} in ${term.file}`} onClick={() => onOpen(term)}>
        Open
      </button>
    </li>
  );
}
