/** The glossary page: one search over every readable project and mesh provider, and the A to Z list when the search is empty. */
import './glossary.css';
import { Search } from 'lucide-react';
import React, { useState } from 'react';
import type { ProjectInfo } from '../projects/api';
import { SEARCH_LIMIT, type GlossaryEntry, type GlossaryQuery } from './api';
import { GlossaryLetters } from './GlossaryLetters';
import { GlossaryTermRow, kindLabel, statusWord } from './GlossaryTermRow';
import { isExactName, searchWords } from './search-text';
import { useGlossary, useProviderProjects, type GlossaryView } from './use-glossary';

/** The workspace header while the glossary is shown: the page searches every project rather than showing one file. */
export const GLOSSARY_HEADING = { title: 'Glossary', subtitle: 'Every term in the projects and mesh providers you may read' };

type Props = {
  projects: ProjectInfo[];
  /** Opens a term's file; answers a sentence for the page when it cannot. */
  onOpen: (term: GlossaryEntry) => string | null;
};

/** The count line beside the filters. */
function countText(view: GlossaryView): string {
  if (view.status === 'search') {
    if (view.terms.length >= SEARCH_LIMIT) return `${SEARCH_LIMIT} or more terms match. Add a word to narrow the search.`;
    return view.terms.length === 1 ? '1 term matches' : `${view.terms.length} terms match`;
  }
  if (view.status === 'alphabetical') return view.page.total === 1 ? '1 term, A to Z' : `${view.page.total} terms, A to Z`;
  return '';
}

/** The line at the foot of the page: what was searched. */
function footerText(projects: number, providers: number, searching: boolean): string {
  const projectWords = projects === 1 ? '1 project' : `${projects} projects`;
  const providerWords = providers === 1 ? '1 mesh provider' : `${providers} mesh providers`;
  const scope = providers > 0 ? `${projectWords} and ${providerWords}` : projectWords;
  return searching ? `Searched ${scope} · accents and capitals are ignored` : scope;
}

type FiltersProps = {
  projects: ProjectInfo[];
  providers: ReadonlySet<string>;
  query: GlossaryQuery;
  kinds: string[];
  statuses: string[];
  count: string;
  onChange: (change: Partial<GlossaryQuery>) => void;
};

function GlossaryFilters({ projects, providers, query, kinds, statuses, count, onChange }: FiltersProps) {
  return (
    <div className="glossary-filters">
      <label>
        Project
        <select value={query.project} onChange={event => onChange({ project: event.target.value })}>
          <option value="">All projects ({projects.length})</option>
          {projects.map(project => (
            <option key={project.slug} value={project.slug}>
              {providers.has(project.slug) ? `${project.name} (mesh provider)` : project.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Kind
        <select value={query.kind} onChange={event => onChange({ kind: event.target.value })}>
          <option value="">All kinds</option>
          {kinds.map(kind => (
            <option key={kind} value={kind}>
              {kindLabel(kind)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Status
        <select value={query.status} onChange={event => onChange({ status: event.target.value })}>
          <option value="">Any status</option>
          {statuses.map(status => (
            <option key={status} value={status}>
              {statusWord(status)}
            </option>
          ))}
        </select>
      </label>
      <span className="glossary-count" role="status">
        {count}
      </span>
    </div>
  );
}

type ResultsProps = { view: GlossaryView; providers: ReadonlySet<string>; onOpen: (term: GlossaryEntry) => void };

/** The search results, or the message when nothing matches. */
function SearchResults({ view, providers, onOpen }: ResultsProps) {
  if (view.status !== 'search') return null;
  if (view.terms.length === 0)
    return (
      <div className="glossary-card glossary-empty">
        <strong>No term matches “{view.text}”</strong>
        <br />
        in the projects and mesh providers you may read. Try a shorter word or another spelling, or clear the filters.
      </div>
    );
  const words = searchWords(view.text);
  return (
    <ul className="glossary-card glossary-list" aria-label="Search results">
      {view.terms.map(term => (
        <GlossaryTermRow
          key={`${term.project}/${term.file}/${term.address}`}
          term={term}
          words={words}
          exact={isExactName(term.name, view.text)}
          fromProvider={providers.has(term.project)}
          onOpen={onOpen}
        />
      ))}
    </ul>
  );
}

/** Renders the glossary page. */
export function GlossaryPage({ projects, onOpen }: Props) {
  const glossary = useGlossary();
  const providers = useProviderProjects();
  const [openProblem, setOpenProblem] = useState('');
  const { view } = glossary;
  function openTerm(term: GlossaryEntry) {
    setOpenProblem(onOpen(term) ?? '');
  }
  const readableProviders = projects.filter(project => providers.has(project.slug)).length;
  return (
    <div className="glossary-page">
      <div className="glossary-body">
        <div className="glossary-card glossary-search-card">
          <div className="glossary-search">
            <Search size={18} aria-hidden="true" />
            <input type="search" aria-label="Search the glossary" placeholder="Search terms and definitions" value={glossary.text} onChange={event => glossary.setText(event.target.value)} />
          </div>
          <GlossaryFilters
            projects={projects}
            providers={providers}
            query={glossary.query}
            kinds={glossary.choices.kinds}
            statuses={glossary.choices.statuses}
            count={countText(view)}
            onChange={glossary.changeQuery}
          />
        </div>
        {openProblem && (
          <div className="glossary-card glossary-empty" role="alert">
            {openProblem}
          </div>
        )}
        {view.status === 'loading' && <div className="glossary-card glossary-empty">Loading the glossary</div>}
        {view.status === 'error' && (
          <div className="glossary-card glossary-empty" role="alert">
            {view.message}
          </div>
        )}
        <SearchResults view={view} providers={providers} onOpen={openTerm} />
        {view.status === 'alphabetical' && (
          <GlossaryLetters view={view} providers={providers} onOpen={openTerm} onLetter={glossary.jumpToLetter} onMore={glossary.showMore} loadingMore={glossary.loadingMore} />
        )}
      </div>
      <div className="glossary-footer">
        {footerText(glossary.query.project ? 1 : projects.length, glossary.query.project ? Number(providers.has(glossary.query.project)) : readableProviders, view.status === 'search')}
      </div>
    </div>
  );
}
