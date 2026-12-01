/** The glossary page's reads: a search while there is text in the box, the A to Z list otherwise, and which projects are mesh providers. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { readProviders } from '../mesh/api';
import { readGlossaryPage, readGlossarySearch, type GlossaryEntry, type GlossaryPage, type GlossaryQuery } from './api';

/** How long typing pauses before the search runs, so each key press does not send a request. */
const TYPING_PAUSE_MS = 250;

/** What the list shows: a search's results, or a part of the A to Z list. */
export type GlossaryView =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'search'; text: string; terms: GlossaryEntry[] }
  | { status: 'alphabetical'; page: GlossaryPage; letter: string };

/** The text after typing has paused. */
function useSettledText(text: string): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}

/**
 * One read at a time. Starting a read aborts the one before it, so an answer that arrives after the
 * search, a filter or the letter changed never replaces what the page shows now.
 */
function useLatestRead() {
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);
  return useCallback(() => {
    current.current?.abort();
    current.current = new AbortController();
    return current.current.signal;
  }, []);
}

/** The glossary state and the actions the page offers. */
export function useGlossary() {
  const [text, setText] = useState('');
  const [query, setQuery] = useState<GlossaryQuery>({ project: '', kind: '', status: '' });
  const [letter, setLetter] = useState('');
  const [view, setView] = useState<GlossaryView>({ status: 'loading' });
  const [loadingMore, setLoadingMore] = useState(false);
  // The filter menus keep the kinds and statuses of the last A to Z answer while a search is shown.
  const [choices, setChoices] = useState<Pick<GlossaryPage, 'kinds' | 'statuses'>>({ kinds: [], statuses: [] });
  const settledText = useSettledText(text).trim();
  const startRead = useLatestRead();

  useEffect(() => {
    const signal = startRead();
    setView({ status: 'loading' });
    setLoadingMore(false);
    const read = settledText
      ? readGlossarySearch(settledText, query, signal).then((terms): GlossaryView => ({ status: 'search', text: settledText, terms }))
      : readGlossaryPage(query, { letter }, signal).then((page): GlossaryView => ({ status: 'alphabetical', page, letter }));
    read
      .then(next => {
        if (!signal.aborted) setView(next);
      })
      .catch(error => {
        if (!signal.aborted) setView({ status: 'error', message: (error as Error).message });
      });
  }, [settledText, query, letter, startRead]);

  useEffect(() => {
    if (view.status === 'alphabetical') setChoices({ kinds: view.page.kinds, statuses: view.page.statuses });
  }, [view]);

  const showMore = useCallback(() => {
    if (view.status !== 'alphabetical' || !view.page.cursor) return;
    const shown = view;
    const signal = startRead();
    setLoadingMore(true);
    readGlossaryPage(query, { cursor: shown.page.cursor ?? undefined }, signal)
      .then(next => {
        if (!signal.aborted) setView({ ...shown, page: { ...next, terms: [...shown.page.terms, ...next.terms] } });
      })
      .catch(error => {
        if (!signal.aborted) setView({ status: 'error', message: (error as Error).message });
      })
      .finally(() => {
        if (!signal.aborted) setLoadingMore(false);
      });
  }, [view, query, startRead]);

  function changeQuery(change: Partial<GlossaryQuery>) {
    setQuery(previous => ({ ...previous, ...change }));
    setLetter('');
  }

  return { text, setText, query, changeQuery, letter, jumpToLetter: setLetter, view, choices, showMore, loadingMore };
}

/** The projects that publish an interface. A failed read leaves the set empty: the mark is a help, not a gate. */
export function useProviderProjects(): ReadonlySet<string> {
  const [providers, setProviders] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const controller = new AbortController();
    readProviders(controller.signal)
      .then(choices => setProviders(new Set(choices.map(choice => choice.project))))
      .catch(() => {
        if (!controller.signal.aborted) setProviders(new Set());
      });
    return () => controller.abort();
  }, []);
  return providers;
}
