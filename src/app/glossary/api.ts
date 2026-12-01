/** Reads the glossary routes and checks each answer before the screen uses it. */
import { isObject } from '../../shared/edit/source-text';
import { apiFetch } from '../projects/api';

/** One term as the glossary routes return it. */
export type GlossaryEntry = {
  name: string;
  kind: string;
  definition: string;
  status: string | null;
  labels: string[];
  synonyms: string[];
  project: string;
  file: string;
  address: string;
};

/** What the alphabetical list adds to a page of terms. */
export type GlossaryPage = { terms: GlossaryEntry[]; cursor: string | null; total: number; letters: string[]; kinds: string[]; statuses: string[] };

/** The filters both routes take. An empty value means no filter. */
export type GlossaryQuery = { project: string; kind: string; status: string };

const isText = (value: unknown): value is string => typeof value === 'string';
const isTextList = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);

function isEntry(value: unknown): value is GlossaryEntry {
  if (!isObject(value)) return false;
  const texts = [value.name, value.kind, value.definition, value.project, value.file, value.address];
  return texts.every(isText) && (value.status === null || isText(value.status)) && isTextList(value.labels) && isTextList(value.synonyms);
}

function parameters(query: GlossaryQuery, extra: [string, string][]): string {
  const filled = [['project', query.project], ['kind', query.kind], ['status', query.status], ...extra].filter(([, value]) => value !== '');
  return new URLSearchParams(filled).toString();
}

async function read(path: string, signal: AbortSignal): Promise<Record<string, unknown>> {
  const response = await apiFetch(path, { signal });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = isObject(body) && isText(body.error) ? body.error : `The glossary could not be read (${response.status}).`;
    throw new Error(message);
  }
  if (!isObject(body) || !Array.isArray(body.terms) || !body.terms.every(isEntry)) throw new Error('The glossary answer could not be read.');
  return body;
}

/** The most results one search asks for. A full answer means there may be more. */
export const SEARCH_LIMIT = 100;

/** Searches names, labels, synonyms and definitions. */
export async function readGlossarySearch(text: string, query: GlossaryQuery, signal: AbortSignal): Promise<GlossaryEntry[]> {
  const body = await read(
    '/api/glossary/search?' +
      parameters(query, [
        ['q', text],
        ['limit', String(SEARCH_LIMIT)],
      ]),
    signal,
  );
  return body.terms as GlossaryEntry[];
}

/** Reads one alphabetical page, from the start, from a letter, or after a cursor. */
export async function readGlossaryPage(query: GlossaryQuery, start: { cursor?: string; letter?: string }, signal: AbortSignal): Promise<GlossaryPage> {
  const extra: [string, string][] = [];
  if (start.cursor) extra.push(['cursor', start.cursor]);
  if (start.letter) extra.push(['from', start.letter]);
  const body = await read('/api/glossary/terms?' + parameters(query, extra), signal);
  const { cursor, total, letters, kinds, statuses } = body;
  if ((cursor !== null && !isText(cursor)) || typeof total !== 'number' || !isTextList(letters) || !isTextList(kinds) || !isTextList(statuses)) {
    throw new Error('The glossary answer could not be read.');
  }
  return { terms: body.terms as GlossaryEntry[], cursor, total, letters, kinds, statuses };
}
