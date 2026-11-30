import { expect, test } from 'bun:test';
import { createHandler } from '../src/server/handler';
import { testWorkspace } from './helpers/temp-data-dir';

const origin = 'http://localhost:5421';

test('alphabetical glossary pages keep identical names separate and validate query options', async () => {
  using workspace = await testWorkspace();
  const prefix = '@prefix skos: <http://www.w3.org/2004/02/skos/core#> .\n';
  const terms = Array.from({ length: 51 }, (_, index) => `<https://example.org/term/${index}> skos:prefLabel "Álpha" .`).join('\n');
  await workspace.seed([{ path: 'terms.ttl', source: prefix + terms + '\n<https://example.org/beta> skos:prefLabel "Beta" .' }], 'Glossary');
  const handler = createHandler(workspace.ws, { port: 5421 });
  const request = (path: string) => handler(new Request(origin + '/api/glossary/' + path));
  const firstResponse = await request('terms?project=glossary');
  expect(firstResponse.status).toBe(200);
  expect(firstResponse.headers.get('Cache-Control')).toBe('no-store');
  const first = await firstResponse.json();
  expect(first.terms).toHaveLength(50);
  expect(first.terms.every((term: { name: string }) => term.name === 'Álpha')).toBe(true);
  expect(typeof first.cursor).toBe('string');

  const next = await (await request('terms?project=glossary&cursor=' + first.cursor)).json();
  expect(next.terms.map((term: { name: string }) => term.name)).toEqual(['Álpha', 'Beta']);
  expect(next.cursor).toBeNull();
  expect(new Set([...first.terms, ...next.terms].map(term => term.address)).size).toBe(52);
  expect((await request('terms?project=missing&cursor=' + first.cursor)).status).toBe(400);
  expect((await request('terms?cursor=not!base64')).status).toBe(400);

  for (const query of ['q=', 'q=alpha&limit=101', 'q=alpha&limit=2.5', 'q=alpha&project=bad/slug']) {
    expect((await request('search?' + query)).status).toBe(400);
  }
  const search = await request('search?q=alpha&limit=1&project=glossary');
  expect(search.status).toBe(200);
  expect((await search.json()).terms).toHaveLength(1);
  expect(await (await request('search?q=%22%3A%2A')).json()).toEqual({ terms: [] });
});
