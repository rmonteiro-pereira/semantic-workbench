import type React from 'react';
import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { AttributeListView } from '../../src/app/attributes/AttributeList';
import { ChangeMark } from '../../src/app/item-diff/ChangeMark';
import { itemAddress, ItemChangeAnnotation } from '../../src/app/item-diff/ItemChangeAnnotation';
import { parseAddress } from '../../src/shared/core/item-address';
const noop = () => {};

test('details and catalog qualify structured locators and remain untouched without an overlay', () => {
  const doc = { project: 'sales', path: 'definitions.ontology.yaml' };
  for (const suffix of ['concept:Customer', 'concept:Customer/relationship:Owns']) {
    const input = parseAddress(`sw1:#ontology:Sales/${suffix}`);
    if (!input.ok) throw new Error('Invalid test address: ' + input.reason);
    expect(itemAddress(doc, input.address)).toBe(`sw1:sales/definitions.ontology.yaml#ontology:Sales/${suffix}`);
    expect(renderToStaticMarkup(<ItemChangeAnnotation document={doc} item={{ address: input.address }} />)).toBe('');
  }
});

test('an attribute passes the unpublished change through its existing annotation slot', () => {
  const entry = { name: 'Email', relationship: {}, relationshipIndex: 0, valueType: 'String' };
  const list = (annotationsFor?: () => React.ReactNode) =>
    renderToStaticMarkup(<AttributeListView entries={[entry]} state={{ kind: 'ready' }} canEdit message="" onAdd={noop} onEdit={noop} onMove={noop} onRemove={noop} annotationsFor={annotationsFor} />);
  const row = list(() => <ChangeMark change="changed" />);
  expect(row).toContain('Email');
  expect(row).toContain('attribute-annotations');
  expect(row).toContain('Not published: changed');
  expect(list()).not.toContain('attribute-annotations');
});

test('a removed attribute uses the usual row and can open its published identity', () => {
  const markup = renderToStaticMarkup(
    <AttributeListView
      entries={[]}
      removed={[{ kind: 'attribute', name: 'Former code', state: 'removed', address: 'former-code', ambiguous: 0, fields: [] }]}
      state={{ kind: 'ready' }}
      canEdit
      message=""
      onAdd={noop}
      onEdit={noop}
      onMove={noop}
      onRemove={noop}
      onOpenRemoved={noop}
    />,
  );
  expect(markup).toContain('Former code');
  expect(markup).toContain('Not published: removed');
  expect(markup).toContain('View published item');
  expect(markup).toContain('Add attribute');
});
