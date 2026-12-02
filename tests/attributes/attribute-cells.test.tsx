// Checks the attribute records as the details panel renders them: the annotation slot that features fill,
// the inherited mark, the order of the row actions, and styles that never clip.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { AttributeListView } from '../../src/app/attributes/AttributeList';
import type { AttributeEntry } from '../../src/shared/attributes/attribute-rule';

const noop = () => {};
const email: AttributeEntry = { name: 'email', relationship: { verbalizes: ['Customer has email'] }, relationshipIndex: 0, valueType: 'String' };
const inherited: AttributeEntry = { name: 'name', relationship: {}, relationshipIndex: 1, valueType: 'String', inheritedFrom: 'Party' };

const attributes = (props: Partial<Parameters<typeof AttributeListView>[0]> = {}) =>
  renderToStaticMarkup(<AttributeListView entries={[email]} state={{ kind: 'ready' }} canEdit message="" onAdd={noop} onEdit={noop} onMove={noop} onRemove={noop} {...props} />);

test('an empty slot adds no wrapper and a filled slot renders after the name', () => {
  expect(attributes()).not.toContain('attribute-annotations');
  const filled = attributes({ annotationsFor: () => <span className="mark">42 requests</span> });
  expect(filled).toContain('<div class="attribute-annotations"><span class="mark">42 requests</span></div>');
  expect(filled.indexOf('email')).toBeLessThan(filled.indexOf('42 requests'));
});

test('an inherited attribute names the concept that declares it and links to it when it can', () => {
  const plain = attributes({ entries: [inherited] });
  expect(plain).toContain('<span class="attribute-inherited">Inherited from Party</span>');
  const linked = attributes({ entries: [inherited], openConcept: noop });
  expect(linked).toContain('<button type="button" class="link">Inherited from Party</button>');
});

test('the branch control comes before Remove, so the destructive action is last', () => {
  const html = attributes({ branchControlFor: () => <button type="button">Start a branch for this item</button> });
  const branch = html.indexOf('Start a branch for this item');
  const remove = html.indexOf('aria-label="Remove email"');
  expect(branch).toBeGreaterThan(-1);
  expect(remove).toBeGreaterThan(-1);
  expect(branch).toBeLessThan(remove);
});

test('the styles hold no ellipsis, line clamp or fixed label width', () => {
  const css = readFileSync('src/app/attributes/attributes.css', 'utf8');
  expect(css).not.toMatch(/text-overflow/);
  expect(css).not.toMatch(/line-clamp/);
  expect(css).not.toMatch(/(?<![-\w])width:\s*\d/);
  expect(css).not.toMatch(/white-space:\s*nowrap/);
});
