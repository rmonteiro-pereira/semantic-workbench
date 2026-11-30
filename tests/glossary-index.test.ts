import { expect, test } from 'bun:test';
import { rmSync } from 'node:fs';
import { listGlossary, searchGlossary } from '../src/server/projects/glossary-index';
import { LOCAL_READER } from '../src/server/projects/reader';
import { testWorkspace } from './helpers/temp-data-dir';

const extraMatches = `
@prefix ex: <https://example.org/vocabulary#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
ex:Accounting skos:prefLabel "Accounting" ; skos:definition "Receita líquida e custos." .
ex:Sales skos:prefLabel "Sales" ; skos:altLabel "Receita líquida" .
`;

test('the scanner rebuilds the same search results with folded text and exact names first', async () => {
  const fixture = await testWorkspace();
  try {
    const source = await Bun.file('tests/fixtures/glossary/vocabulary.ttl').text();
    await fixture.seed([{ path: 'vocabulary.ttl', source: source + extraMatches }], 'Glossary');
    const { ws } = fixture;
    const files = ws.documentIndexFor('glossary', LOCAL_READER);
    const results = searchGlossary(ws.cache.db, files, 'RECEITA liquida', 10);
    expect(results.map(term => term.name)).toEqual(['Receita líquida', 'Accounting', 'Sales']);
    expect(searchGlossary(ws.cache.db, files, 'net revenue', 10).map(term => term.name)).toEqual(['Receita líquida']);
    expect(searchGlossary(ws.cache.db, files, 'vendas liquidas', 10).map(term => term.name)).toEqual(['Receita líquida']);
    expect(searchGlossary(ws.cache.db, files, 'liquida', 10)).toHaveLength(3);
    expect(searchGlossary(ws.cache.db, files, 'RECEITA liquida', 1)).toEqual(results.slice(0, 1));
    const listed = listGlossary(ws.cache.db, files, 20);

    ws.close();
    for (const suffix of ['', '-wal', '-shm']) rmSync(ws.layout.cache + suffix, { force: true });
    using rebuilt = await testWorkspace({ root: fixture.root });
    expect(rebuilt.ws.cache.rebuilt).toBe(true);
    const rebuiltFiles = rebuilt.ws.documentIndexFor('glossary', LOCAL_READER);
    expect(searchGlossary(rebuilt.ws.cache.db, rebuiltFiles, 'RECEITA liquida', 10)).toEqual(results);
    expect(listGlossary(rebuilt.ws.cache.db, rebuiltFiles, 20)).toEqual(listed);
  } finally {
    fixture.dispose();
  }
});

test('blob text survives shared-copy metadata changes and is removed with the last reference', async () => {
  using fixture = await testWorkspace();
  const { ws } = fixture;
  await fixture.seed([{ path: 'vocabulary.ttl', source: extraMatches }], 'Glossary');
  const original = ws.cache.files('glossary')[0];
  const copy = ws.cache.forCopy('personal');
  copy.put({ ...original, gitState: 'modified' }, ws.cache.entities(original.project, original.path), []);
  ws.cache.remove(original.project, original.path);
  expect(searchGlossary(ws.cache.db, copy.files(), 'receita liquida', 10)).toHaveLength(2);
  ws.cache.removeCopy('personal');
  expect(ws.cache.db.query("SELECT rowid FROM glossary_text WHERE glossary_text MATCH 'receita'").all()).toEqual([]);
});

test('search folds decomposed accents, Greek sigma variants and Cyrillic diacritics', async () => {
  using fixture = await testWorkspace();
  const source = `
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
<https://example.org/athens> skos:prefLabel "Αθήνα" .
<https://example.org/market> skos:prefLabel "Market" ; skos:altLabel "Αθήνα" .
<https://example.org/way> skos:prefLabel "οδός" .
<https://example.org/fir> skos:prefLabel "ёлка" .
`;
  await fixture.seed([{ path: 'vocabulary.ttl', source }], 'Glossary');
  const db = fixture.ws.cache.db;
  const files = fixture.ws.documentIndexFor('glossary', LOCAL_READER);
  const names = (query: string) => searchGlossary(db, files, query, 10).map(term => term.name);
  expect(names('αθηνα')).toEqual(['Αθήνα', 'Market']);
  expect(names('Αθη\u0301να')).toEqual(['Αθήνα', 'Market']);
  expect(names('ΟΔΟΣ')).toEqual(['οδός']);
  expect(names('елка')).toEqual(['ёлка']);
});
