/** The A to Z list: a bar of letters that jumps to the first term of a letter, and the terms grouped under their first letter. */
import React from 'react';
import type { GlossaryEntry } from './api';
import { GlossaryTermRow } from './GlossaryTermRow';
import { foldCharacter } from './search-text';
import type { GlossaryView } from './use-glossary';

type Props = {
  view: Extract<GlossaryView, { status: 'alphabetical' }>;
  providers: ReadonlySet<string>;
  onOpen: (term: GlossaryEntry) => void;
  onLetter: (letter: string) => void;
  onMore: () => void;
  loadingMore: boolean;
};

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

/** The letter a term is filed under: the folded first character of its name, as the server lists it. */
function letterOf(term: GlossaryEntry): string {
  return foldCharacter([...term.name][0] ?? '');
}

/** A folded letter as the bar and the headings show it. */
function letterLabel(letter: string): string {
  return letter.toUpperCase();
}

/** The terms in order, grouped by their letter. */
function groupByLetter(terms: GlossaryEntry[]): [string, GlossaryEntry[]][] {
  const groups = new Map<string, GlossaryEntry[]>();
  for (const term of terms) {
    const letter = letterOf(term);
    groups.set(letter, [...(groups.get(letter) ?? []), term]);
  }
  return [...groups];
}

/** A to Z first, then any other first letters the glossary holds, such as digits or other scripts. */
function barLetters(present: string[]): string[] {
  return [...ALPHABET, ...present.filter(letter => !ALPHABET.includes(letter))];
}

/** Renders the letter bar, the grouped terms and the button for the next page. */
export function GlossaryLetters({ view, providers, onOpen, onLetter, onMore, loadingMore }: Props) {
  const present = new Set(view.page.letters);
  return (
    <div className="glossary-card">
      <nav className="glossary-letters" aria-label="Jump to a letter">
        {barLetters(view.page.letters).map(letter =>
          present.has(letter) ? (
            <button key={letter} type="button" aria-current={view.letter === letter ? 'true' : undefined} onClick={() => onLetter(letter)}>
              {letterLabel(letter)}
            </button>
          ) : (
            <span key={letter} aria-hidden="true">
              {letterLabel(letter)}
            </span>
          ),
        )}
      </nav>
      {view.page.terms.length === 0 && <div className="glossary-empty">No term in the projects and mesh providers you may read matches these filters.</div>}
      {groupByLetter(view.page.terms).map(([letter, terms]) => (
        <section key={letter} aria-label={`Terms under ${letterLabel(letter)}`}>
          <h3 className="glossary-letter-head">{letterLabel(letter)}</h3>
          <ul className="glossary-list">
            {terms.map(term => (
              <GlossaryTermRow key={`${term.project}/${term.file}/${term.address}`} term={term} words={[]} exact={false} fromProvider={providers.has(term.project)} onOpen={onOpen} />
            ))}
          </ul>
        </section>
      ))}
      {view.page.cursor && (
        <div className="glossary-more">
          <button type="button" onClick={onMore} disabled={loadingMore}>
            {loadingMore ? 'Loading more terms' : 'Show more terms'}
          </button>
        </div>
      )}
    </div>
  );
}
