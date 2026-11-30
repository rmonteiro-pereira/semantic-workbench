import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { formatAddress } from '../src/shared/core/item-address';
import { inspect } from '../src/shared/core/model';
import { extractGlossary } from '../src/shared/glossary/extract';

function fixtureTerms(path: string) {
  return extractGlossary(inspect(readFileSync(path, 'utf8'), path.split('/').at(-1)));
}

test('Ossie indexes nested field descriptions and standard agent-context synonyms', () => {
  const terms = fixtureTerms('public/examples/ossie/tpcds_semantic_model.yaml');
  const field = terms.find(term => term.name === 'ss_sold_date_sk')!;
  expect(field).toMatchObject({ kind: 'field', synonyms: ['sale date', 'transaction date'], definition: 'Foreign key to date dimension' });
  expect(formatAddress(field.address as Exclude<typeof field.address, string>)).toEndWith('/dataset:store_sales/field:ss_sold_date_sk');
  expect(terms.find(term => term.name === 'store_sales')?.synonyms).toContain('POS data');
});

test('Tessera uses the registered agent context and governance status', () => {
  const terms = fixtureTerms('tests/fixtures/tessera/additions/project/ontology.yaml');
  expect(terms.find(term => term.name === 'Customer')).toMatchObject({
    address: {
      chain: [
        { kind: 'ontology', name: 'Retail' },
        { kind: 'concept', name: 'Customer' },
      ],
    },
    kind: 'concept',
    definition: 'A person who buys.',
    synonyms: ['client', 'buyer'],
    status: 'deprecated',
  });
});

test('ODCS reads contract and property descriptions', () => {
  const terms = fixtureTerms('public/examples/commerce/commerce.odcs.yaml');
  expect(terms.find(term => term.kind === 'contract')).toMatchObject({ name: 'Commerce warehouse contract', status: 'active' });
  expect(terms.find(term => term.kind === 'contract')?.definition).toStartWith('Governed customer and order data for daily revenue reporting.');
  expect(terms.find(term => term.name === 'customer_id' && term.definition === 'Customer customer id.')).toMatchObject({
    address: { chain: [{ kind: 'contract' }, { kind: 'object', name: 'customers' }, { kind: 'property', name: 'customer_id' }] },
    kind: 'property',
    synonyms: [],
  });
});

test('RDF uses only the requested literal predicates and emits named resource IRIs', () => {
  const terms = fixtureTerms('tests/fixtures/glossary/vocabulary.ttl');
  expect(terms.find(term => term.name === 'Receita líquida')).toEqual({
    address: 'https://example.org/vocabulary#NetRevenue',
    name: 'Receita líquida',
    kind: 'Concept',
    definition: 'Receita após deduções.',
    labels: ['Net revenue'],
    synonyms: ['Vendas líquidas'],
    status: null,
  });
  expect(terms.find(term => term.name === 'Cost')?.address).toBe('urn:example:cost');
  expect(terms.some(term => term.name === 'Anonymous term')).toBe(false);
});

test('one unaddressable field does not prevent other terms from being extracted', () => {
  const source = readFileSync('public/examples/ossie/tpcds_semantic_model.yaml', 'utf8');
  const longName = 'ss_sold_date_sk' + 'x'.repeat(4096);
  const model = inspect(source.replaceAll('ss_sold_date_sk', longName), 'tpcds_semantic_model.yaml');
  const terms = extractGlossary(model);
  expect(terms.some(term => term.name === longName)).toBe(false);
  expect(terms.some(term => term.name === 'ss_item_sk')).toBe(true);
});
