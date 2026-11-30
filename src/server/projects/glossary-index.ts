import type { Database } from 'bun:sqlite';
import { posix } from 'node:path';
import type { Address } from '../../shared/core/item-address';
import type { GlossaryTerm } from '../../shared/glossary/term';

/** Search metadata and the full-text fields belonging to each indexed item. */
export const GLOSSARY_SCHEMA = `
CREATE TABLE glossary_terms(
  id INTEGER PRIMARY KEY, hash TEXT NOT NULL, basename TEXT NOT NULL, ordinal INTEGER NOT NULL,
  address TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, sort_name TEXT NOT NULL, definition TEXT NOT NULL, status TEXT,
  UNIQUE(hash, basename, ordinal));
CREATE TABLE glossary_fields(id INTEGER PRIMARY KEY, term INTEGER NOT NULL, text TEXT NOT NULL);
CREATE INDEX glossary_fields_term ON glossary_fields(term);
CREATE VIRTUAL TABLE glossary_text USING fts5(text, content='glossary_fields', tokenize='unicode61 remove_diacritics 2');
CREATE TRIGGER glossary_field_insert AFTER INSERT ON glossary_fields BEGIN
  INSERT INTO glossary_text(rowid, text) VALUES (new.id, new.text);
END;
CREATE TRIGGER glossary_field_delete AFTER DELETE ON glossary_fields BEGIN
  INSERT INTO glossary_text(glossary_text, rowid, text) VALUES ('delete', old.id, old.text);
END;
CREATE TRIGGER glossary_term_delete AFTER DELETE ON glossary_terms BEGIN
  DELETE FROM glossary_fields WHERE term=old.id;
END;`;

function fold(text: string): string {
  // The FTS tokenizer strips Latin accents. Other scripts need the same normalization before tokenization.
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ς', 'σ');
}

/** Replaces an indexed blob's vocabulary inside the caller's cache transaction. */
export function putGlossary(db: Database, hash: string, basename: string, terms: GlossaryTerm[]) {
  db.query('DELETE FROM glossary_terms WHERE hash=? AND basename=?').run(hash, basename);
  const insertTerm = db.query('INSERT INTO glossary_terms(hash, basename, ordinal, address, kind, name, sort_name, definition, status) VALUES (?,?,?,?,?,?,?,?,?)');
  const insertField = db.query('INSERT INTO glossary_fields(term, text) VALUES (?,?)');
  for (const [ordinal, term] of terms.entries()) {
    const item = insertTerm.run(hash, basename, ordinal, JSON.stringify(term.address), term.kind, term.name, fold(term.name), term.definition, term.status);
    for (const text of [term.name, ...term.labels, ...term.synonyms, term.definition]) {
      const searchableText = fold(text);
      if (searchableText.trim()) insertField.run(item.lastInsertRowid, searchableText);
    }
  }
}

/** Identifies an exact indexed blob at an already selected project file. */
export type GlossaryFile = { project: string; path: string; hash: string };

/** A ranked term with its document location and stable alphabetical position. */
export type IndexedTerm = Pick<GlossaryTerm, 'kind' | 'name' | 'definition' | 'status'> & {
  address: Address | string;
  project: string;
  file: string;
  hash: string;
  sortName: string;
  ordinal: number;
};

/** Selects the next page after a term's alphabetical position. */
export type GlossaryPosition = [sortName: string, name: string, project: string, file: string, ordinal: number];

const FROM_FILES = `
FROM json_each($files) AS file
JOIN glossary_terms AS term ON term.hash=json_extract(file.value,'$[2]') AND term.basename=json_extract(file.value,'$[3]')`;
const SELECT_TERMS = `
SELECT term.address, term.kind, term.name, term.definition, term.status, term.hash, term.sort_name AS sortName, term.ordinal,
       json_extract(file.value,'$[0]') AS project, json_extract(file.value,'$[1]') AS file
${FROM_FILES}`;
const POSITION = 'sortName, name, project, file, ordinal';

function fileParameter(files: readonly GlossaryFile[]) {
  return JSON.stringify(files.map(file => [file.project, file.path, file.hash, posix.basename(file.path)]));
}

function unpack(rows: (Omit<IndexedTerm, 'address'> & { address: string })[]): IndexedTerm[] {
  return rows.map(row => ({ ...row, address: JSON.parse(row.address) }));
}

/** Searches indexed terms in the supplied file set, putting exact names first. */
export function searchGlossary(db: Database, files: readonly GlossaryFile[], query: string, limit: number): IndexedTerm[] {
  const exact = fold(query);
  const tokens = exact.match(/[\p{L}\p{N}\p{Co}]+/gu);
  if (!tokens?.length) return [];
  const match = tokens.map(token => `"${token}"`).join(' AND ');
  const rows = db
    .query<Omit<IndexedTerm, 'address'> & { address: string }, Record<string, string | number>>(`
    ${SELECT_TERMS}
    WHERE term.id IN (SELECT field.term FROM glossary_text JOIN glossary_fields AS field ON field.id=glossary_text.rowid WHERE glossary_text MATCH $match)
    ORDER BY term.sort_name=$exact DESC, ${POSITION} LIMIT $limit
  `)
    .all({ $files: fileParameter(files), $match: match, $exact: exact, $limit: limit });
  return unpack(rows);
}

/** Lists indexed terms in alphabetical order within the supplied file set. */
export function listGlossary(db: Database, files: readonly GlossaryFile[], limit: number, after?: GlossaryPosition): IndexedTerm[] {
  const rows = db
    .query<Omit<IndexedTerm, 'address'> & { address: string }, Record<string, string | number | null>>(`
    SELECT * FROM (${SELECT_TERMS})
    WHERE $sortName IS NULL OR (${POSITION}) > ($sortName, $name, $project, $file, $ordinal)
    ORDER BY ${POSITION} LIMIT $limit
  `)
    .all({
      $files: fileParameter(files),
      $limit: limit,
      $sortName: after?.[0] ?? null,
      $name: after?.[1] ?? null,
      $project: after?.[2] ?? null,
      $file: after?.[3] ?? null,
      $ordinal: after?.[4] ?? null,
    });
  return unpack(rows);
}

/** Finds a page position in a blob already selected by the reader. */
export function glossaryPosition(db: Database, file: GlossaryFile, ordinal: number): GlossaryPosition | undefined {
  const term = db
    .query<{ sortName: string; name: string }, [string, string, number]>('SELECT sort_name AS sortName, name FROM glossary_terms WHERE hash=? AND basename=? AND ordinal=?')
    .get(file.hash, posix.basename(file.path), ordinal);
  if (term) return [term.sortName, term.name, file.project, file.path, ordinal];
}
