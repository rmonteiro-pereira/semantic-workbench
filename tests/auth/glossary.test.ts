import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createAccessControl } from '../../src/server/auth/authorize';
import { meshWorkspace, MESH_PROJECTS, publishDependent } from '../helpers/mesh-workspace';
import { accessFixture, person } from './access-fixture';
import { signedIn } from './working-copy-fixture';

test('glossary excludes a restricted file, a hidden project and an imported provider the reader cannot open', async () => {
  using fixture = await meshWorkspace('separate');
  await publishDependent(fixture);
  await fixture.fixture.seed([{ path: 'vocabulary.ttl', source: '<https://example.org/Reserve> <http://www.w3.org/2000/01/rdf-schema#label> "Reserve" .' }], 'Warehouse');

  const options = accessFixture();
  const projects = JSON.parse(readFileSync('tests/fixtures/tessera/mesh/access/projects.json', 'utf8'));
  projects.projects.warehouse = { stewards: [], restricted: [], protectedBranches: ['main'] };
  const grants = ['alice', 'bob'].map(name => ({
    id: `glossary-${name}`,
    roleId: 'viewer',
    member: { kind: 'email' as const, email: `${name}@example.org` },
    scope: { kind: 'projects' as const, projects: name === 'alice' ? ['retail', 'units'] : [...MESH_PROJECTS, 'warehouse'] },
    addedBy: 'fixture',
    addedAt: '2026-11-17T00:00:00Z',
  }));
  const access = createAccessControl({ ...options, knownProjects: () => [...MESH_PROJECTS, 'warehouse'], config: { ...options.config, projects, grants } });
  const as = signedIn(fixture.ws, access);
  const partial = as(person('alice'));
  const complete = as(person('bob'));

  const termList = '/api/glossary/terms';
  const fullList = await complete.call(termList);
  expect(fullList.status).toBe(200);
  expect(fullList.body.terms.map((term: { name: string }) => term.name)).toEqual(expect.arrayContaining(['Customer', 'Invoice', 'Order', 'Reserve']));
  const publicList = await partial.call(termList);
  expect(publicList.status).toBe(200);
  expect(publicList.body.terms.map((term: { name: string }) => term.name)).toEqual(['Order', 'Quantity', 'retail', 'units']);

  for (const query of ['Customer', 'Reserve', 'Invoice', 'fin.Invoice']) {
    expect(await partial.call(`/api/glossary/search?q=${query}`)).toEqual({ status: 200, body: { terms: [] } });
  }
  expect(await partial.call(termList + '?project=finance')).toEqual(await partial.call(termList + '?project=missing'));
  expect((await partial.call('/api/glossary/search?q=Order')).body.terms[0]).toMatchObject({
    name: 'Order',
    kind: 'concept',
    project: 'retail',
    file: 'ontology.yaml',
    definition: '',
    status: null,
    address: 'sw1:retail/ontology.yaml#ontology:retail/concept:Order',
  });
  const customer = fullList.body.terms.find((term: { name: string }) => term.name === 'Customer');
  const resolved = await complete.call('/api/projects/retail/item-addresses/resolve', 'POST', { address: customer.address });
  expect(resolved.status).toBe(200);
  expect(resolved.body.status).toBe('found');
});
