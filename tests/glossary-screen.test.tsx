// Checks the glossary screen's pure parts: marking matched words, finding a term's item in its opened file, and one term's row.
import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { inspect } from '../src/shared/core/model';
import { GlossaryTermRow } from '../src/app/glossary/GlossaryTermRow';
import { termEntityId } from '../src/app/glossary/use-glossary-open';
import { highlightPieces, isExactName, searchWords } from '../src/app/glossary/search-text';
import type { GlossaryEntry } from '../src/app/glossary/api';

const marked = (text: string, query: string) =>
  highlightPieces(text, searchWords(query))
    .filter(piece => piece.matched)
    .map(piece => piece.text);

test('a search marks whole words in any letter case and with any accents, and nothing inside longer words', () => {
  expect(marked('Receita líquida e LIQUIDEZ', 'RECEITA liquida')).toEqual(['Receita', 'líquida']);
  expect(marked('Liquidação líquida', 'liquida')).toEqual(['líquida']);
  expect(marked('Αθήνα', 'αθηνα')).toEqual(['Αθήνα']);
  expect(
    highlightPieces('Margem', [])
      .map(piece => piece.text)
      .join(''),
  ).toBe('Margem');
});

test('the exact-name chip ignores accents, capitals and spacing but not other words', () => {
  expect(isExactName('Receita líquida', '  receita   LIQUIDA ')).toBe(true);
  expect(isExactName('Receita líquida', 'receita')).toBe(false);
  expect(isExactName('Receita', '')).toBe(false);
});

test('a term opens on its own item: a structured address by its locator, an RDF resource by its IRI', () => {
  const source = 'version: 0.2.0.dev0\nname: Sales\ndatasets:\n  - name: orders\n    source: sales.orders\n    fields: [{name: id, expression: {dialects: [{dialect: ANSI_SQL, expression: id}]}}]\n';
  const entities = inspect(source, 'sales.semantic.yaml').entities;
  const dataset = entities.find(entity => entity.name === 'orders')!;
  const address = 'sw1:sales/sales.semantic.yaml#model:Sales/dataset:orders';
  expect(termEntityId({ project: 'sales', file: 'sales.semantic.yaml', address }, entities)).toBe(dataset.id);
  const resource = { id: 'https://example.org/Revenue' } as (typeof entities)[number];
  expect(termEntityId({ project: 'sales', file: 'vocabulary.ttl', address: 'https://example.org/Revenue' }, [resource])).toBe('https://example.org/Revenue');
  expect(termEntityId({ project: 'sales', file: 'vocabulary.ttl', address: 'https://example.org/Gone' }, [resource])).toBe('');
  expect(termEntityId({ project: 'sales', file: 'sales.semantic.yaml', address: 'sw1:sales/sales.semantic.yaml#model:Sales/dataset:missing' }, entities)).toBe('');
});

test('a term row shows the kind, the status, the other names, where it lives and a named Open button', () => {
  const term: GlossaryEntry = {
    name: 'Receita líquida',
    kind: 'metric',
    definition: 'Receita bruta menos devoluções.',
    status: 'approved',
    labels: [],
    synonyms: ['net revenue'],
    project: 'finance',
    file: 'finance.semantic.yaml',
    address: 'sw1:finance/finance.semantic.yaml#model:Finance/metric:Receita%20l%C3%ADquida',
  };
  const html = renderToStaticMarkup(<GlossaryTermRow term={term} words={searchWords('receita liquida')} exact fromProvider onOpen={() => {}} />);
  const text = html.replace(/<[^>]+>/g, '');
  expect(text).toContain('Exact name');
  expect(text).toContain('Metric');
  expect(text).toContain('Approved');
  expect(text).toContain('Also called: net revenue');
  expect(text).toContain('from mesh provider');
  expect(html).toContain('<mark>Receita</mark>');
  expect(html).toContain('aria-label="Open Receita líquida in finance.semantic.yaml"');
  const plain = renderToStaticMarkup(<GlossaryTermRow term={{ ...term, status: null, synonyms: [], definition: '' }} words={[]} exact={false} fromProvider={false} onOpen={() => {}} />).replace(
    /<[^>]+>/g,
    '',
  );
  expect(plain).not.toContain('Also called');
  expect(plain).not.toContain('Approved');
  expect(plain).toContain('No definition yet.');
});
