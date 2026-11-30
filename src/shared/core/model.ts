/** Inspects structured and RDF documents into entities, relationships and validation findings. */
import { absoluteItemAddress, addressAtModelPath, addressesOfModel } from './model-addresses';
import { formatAddress, type Address } from './item-address';
import { OSSIE_BUILTINS, builtinConcept } from '../mappings/ossie-builtins';
import { isMapping } from '../mappings/mapping-schema';
import { expandIri, namespaceOf, prefixMap, type Namespace } from '../validation/iri';
import { locateInner } from '../metrics/extension';
import { datasetReferences } from '../metrics/deps';
import { odcsForeignKeys } from '../odcs/foreign-keys';
import { parseDocument } from 'yaml';
import { valuePatches } from '../edit/yaml-patch';
import { applyPatches } from '../editor/patch';
import { inspectRdf, rdfSyntax } from '../validation/rdf';
import { isNotValidated, validateStructured, type ValidationOptions } from '../validation/validation';
import { InputError, validateEnvelope, type Issue } from '../validation/diagnostics';
import { checkImports, providerOf, type ImportedConcept, type ResolvedImportInterface } from '../tessera/imports';
import { rewriteConceptReferences } from '../tessera/qualify';
import { combineUnit } from '../tessera/unit-model';
import type { OntologyUnit } from '../tessera/unit-structure';
import { documentFormat } from '../tessera/validate';
/** Describes a model item displayed in the catalog and graph. */
export type Entity = {
  id: string;
  name: string;
  kind: string;
  path: (string | number)[];
  description: string;
  fields: string[];
  definition?: any;
  readOnlyForm?: boolean;
  declaredDomains?: string[];
  namespace?: Namespace;
  rdfIri?: string;
  imported?: ImportedConcept;
};
/** Describes a structured definition item with its required locator. */
export type StructuredEntity = Entity & { address: Address };
/** Describes a built-in concept with no source-document locator. */
export type BuiltinEntity = Entity & { kind: 'Built-in concept' };
/** Describes a directed, labeled link between model entities. */
export type Relationship = {
  id: string;
  source: string;
  target: string;
  label: string;
  data: { path: (string | number)[]; definition: any; kind: string; readOnlyForm?: boolean };
};
/** Describes a structured link through the locator of its source definition. */
export type StructuredRelationship = Relationship & { address: Address };
/** Narrows mixed display entities to structured, addressable definitions. */
export function isStructuredEntity(entity: Entity): entity is StructuredEntity {
  return Object.hasOwn(entity, 'address');
}
function validateModelEnvelope(source: string, filename: string, maxDocumentBytes?: number) {
  validateEnvelope(source, filename, maxDocumentBytes);
  if (/\.(trig|nq|jsonld|ofn|omn)$/i.test(filename))
    throw new InputError([
      {
        severity: 'error',
        code: 'unsupported',
        path: '/',
        message: 'Unsupported serialization. Use YAML/JSON, Turtle, N-Triples, N3, or RDF/XML.',
      },
    ]);
  if (filename.toLowerCase().endsWith('.json'))
    try {
      JSON.parse(source);
    } catch (error) {
      throw new InputError([{ severity: 'error', code: 'json', path: '/', message: (error as Error).message }]);
    }
}

function parseModelObject(source: string) {
  const doc = parseDocument(source, { uniqueKeys: true });
  if (doc.errors.length)
    throw new InputError(
      doc.errors.map(error => ({
        severity: 'error',
        code: 'syntax',
        path: '/',
        message: error.message,
        line: error.linePos?.[0].line,
        column: error.linePos?.[0].col,
      })),
    );
  if (doc.warnings.length)
    throw new InputError(
      doc.warnings.map(warning => ({
        severity: 'error',
        code: 'yaml-tag',
        path: '/',
        message: warning.message,
        line: warning.linePos?.[0].line,
        column: warning.linePos?.[0].col,
      })),
    );
  let data: any;
  try {
    data = doc.toJS({ maxAliasCount: 100 });
  } catch (error) {
    throw new InputError([{ severity: 'error', code: 'aliases', path: '/', message: (error as Error).message }]);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw new InputError([
      {
        severity: 'error',
        code: 'structure',
        path: '/',
        message: 'Expected a YAML or JSON object.',
      },
    ]);
  return { doc, data };
}

/** Reads a structured document before model validation, so ambiguous locators remain visible. */
export function parseStructuredModel(source: string, filename: string): Record<string, unknown> | null {
  validateModelEnvelope(source, filename);
  if (rdfSyntax(source, filename)) return null;
  const { data } = parseModelObject(source);
  try {
    JSON.stringify(data);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throw new InputError([{ severity: 'error', code: 'aliases', path: '/', message: 'Expected a document without recursive aliases.' }]);
  }
  return data;
}

/** Parses a document into model entities, relationships and validation findings. */
export function inspect(source: string, filename = 'definition.yaml', options: ValidationOptions = {}): ReturnType<typeof inspectRdf> | ReturnType<typeof inspectStructuredModel> {
  validateModelEnvelope(source, filename, options.maxDocumentBytes);
  const syntax = rdfSyntax(source, filename);
  if (syntax) return inspectRdf(source, filename, syntax);
  const { doc, data } = parseModelObject(source);
  // A "not validated" notice is about the whole file, so it carries no line and the editor lists it above the text.
  const locate = (items: Issue[]) =>
    items.map(issue => {
      if (isNotValidated(issue)) return issue;
      const path = issue.path
        .split('/')
        .slice(1)
        .map(s => s.replace(/~1/g, '/').replace(/~0/g, '~'));
      let node: any;
      while (path.length) {
        node = doc.getIn(path, true);
        if (node?.range) break;
        path.pop();
      }
      // Findings inside a SEMANTIC_WORKBENCH JSON block point at the offending key in that block.
      const offset = issue.innerPath && node?.range ? locateInner(source, node.range[0], node.range[1], issue.innerPath) : (node?.range?.[0] ?? 0);
      const before = source.slice(0, offset);
      return {
        ...issue,
        line: before.split('\n').length,
        column: offset - (before.lastIndexOf('\n') + 1) + 1,
      };
    });
  let issues: Issue[];
  try {
    issues = locate(validateStructured(data, true, options));
  } catch (error) {
    if (error instanceof InputError) throw new InputError(locate(error.issues));
    throw error;
  }
  return inspectStructuredModel(data, issues);
}

/** Inspects a composed ontology while retaining the original source file of each item. */
export function inspectOntologyUnit(unit: OntologyUnit, project?: string, providers?: readonly ResolvedImportInterface[]) {
  const combined = combineUnit(unit);
  const data = combined.ontology;
  const imports = providers ? checkImports(unit, providers) : undefined;
  const imported = importedDefinitions(imports?.findings.length ? new Map() : (imports?.aliases ?? new Map()), providers ?? []);
  const ontology = [...data.ontology, ...[...imported.values()].map(item => item.definition)];
  const model = inspectStructuredModel({ ...data, ontology }, imports?.findings ?? []);
  if (project !== undefined) {
    function sourceAddress(address: Address) {
      const file = combined.itemFiles.get(formatAddress(address));
      return file ? absoluteItemAddress(address, { project: project!, document: file.split('/') }) : address;
    }
    for (const entity of model.entities) if (isStructuredEntity(entity)) entity.address = sourceAddress(entity.address);
    for (const edge of model.edges) edge.address = sourceAddress(edge.address);
  }
  for (const entity of model.entities) {
    const item = imported.get(entity.name);
    if (!item) continue;
    entity.imported = item.owner;
    entity.readOnlyForm = true;
    if (isStructuredEntity(entity)) {
      const scope = item.scope ? { kind: 'ontology' as const, name: item.scope } : { kind: 'ontology' as const, position: 0 };
      const chain = [scope, { kind: 'concept' as const, name: item.owner.concept }];
      entity.address = { grammar: 1, form: 'absolute', project: item.owner.project, document: item.owner.ontology.split('/'), chain, snapshot: item.owner.version };
    }
  }
  for (const edge of model.edges) {
    const conceptIndex = edge.data.path[1];
    if (typeof conceptIndex === 'number' && conceptIndex >= data.ontology.length) edge.data.readOnlyForm = true;
  }
  return { ...model, itemFiles: combined.itemFiles, itemSources: combined.itemSources };
}

function importedDefinitions(aliases: ReturnType<typeof checkImports>['aliases'], providers: readonly ResolvedImportInterface[]) {
  const imported = new Map<string, { owner: ImportedConcept; scope?: string; definition: Record<string, unknown> }>();
  for (const [alias, entry] of aliases) {
    const provider = providerOf(entry, providers);
    if (!provider) continue;
    for (const concept of entry.concepts) {
      const definition = provider.concepts.get(concept);
      if (!definition) continue;
      const name = `${alias}.${concept}`;
      const rewrite = (reference: string) => (entry.concepts.includes(reference) ? `${alias}.${reference}` : reference);
      const owner = { project: provider.project, ontology: provider.ontology, version: provider.version, concept, alias };
      imported.set(name, { owner, scope: provider.ontologyName ?? provider.scope, definition: { ...rewriteConceptReferences(definition, rewrite), concept: name } });
    }
  }
  return imported;
}

/** The SQL texts of an Ossie expression: the 0.3 draft's portable `sql`, then each dialect's text. */
function expressionTexts(expression: any): string[] {
  const dialects = Array.isArray(expression?.dialects) ? expression.dialects : [];
  const texts = dialects.map((dialect: any) => dialect?.expression).filter((text: unknown): text is string => typeof text === 'string');
  return typeof expression?.sql === 'string' ? [expression.sql, ...texts] : texts;
}

function inspectStructuredModel(data: any, issues: Issue[]) {
  const entities: Entity[] = [];
  const edges: Relationship[] = [];
  const add = (item: any, path: (string | number)[], kind: string) => {
    if (!item || typeof item !== 'object') throw Error(`${path.join('.')} must be an object`);
    const name = item.concept ?? item.name;
    if (typeof name !== 'string' || !name) throw Error(`${path.join('.')}: name is required`);
    const id = path.join('/');
    entities.push({
      id,
      definition: item,
      ...(data.kind === 'DataContract' && typeof data.domain === 'string' ? { declaredDomains: [data.domain] } : {}),
      name,
      kind,
      path,
      description: item.description ?? '',
      fields: (item.properties ?? item.fields ?? []).map((f: any) => f.name),
    });
    return id;
  };
  // Datasets, joins and metrics of one semantic model, at `prefix` inside the document. Metric
  // edges come from the syntax-aware reference scan (src/shared/metrics/deps.ts), not substring matches.
  const addSemanticModel = (semanticModel: any, prefix: (string | number)[], mi: number) => {
    if (!semanticModel.name || !Array.isArray(semanticModel.datasets) || !semanticModel.datasets.length) throw Error('Ossie model requires a name and non-empty datasets');
    semanticModel.datasets.forEach((x: any, i: number) => {
      if (!x.source) throw Error(`Dataset ${x.name}: source required`);
      add(x, [...prefix, 'datasets', i], 'Dataset');
    });
    const byName = new Map(entities.filter(e => e.kind === 'Dataset' && e.path.slice(0, prefix.length).join('/') === prefix.join('/')).map(e => [e.name, e]));
    for (const [ri, relationship] of (semanticModel.relationships ?? []).entries()) {
      const fromDataset = byName.get(relationship.from);
      const toDataset = byName.get(relationship.to);
      if (!fromDataset || !toDataset) throw Error(`Relationship ${relationship.name}: unknown dataset`);
      if (!relationship.from_columns?.length || relationship.from_columns.length !== relationship.to_columns?.length)
        throw Error(`Relationship ${relationship.name}: join keys must have equal lengths`);
      edges.push({
        id: `join-${mi}-${edges.length}`,
        source: fromDataset.id,
        target: toDataset.id,
        label: relationship.name,
        data: {
          path: [...prefix, 'relationships', ri],
          definition: relationship,
          kind: 'Dataset relationship',
        },
      });
    }
    const datasetNames = new Set(byName.keys());
    for (const [i, mx] of (semanticModel.metrics ?? []).entries()) {
      const metricId = add(mx, [...prefix, 'metrics', i], 'Metric');
      const used = new Set(expressionTexts(mx.expression).flatMap(text => datasetReferences(text, datasetNames)));
      for (const name of used as Set<string>) {
        const dataset = byName.get(name)!;
        edges.push({
          id: `metric-${mi}-${i}-${dataset.id}`,
          source: dataset.id,
          target: metricId,
          label: 'used by metric',
          data: {
            path: [...prefix, 'metrics', i],
            definition: mx,
            kind: 'Metric expression reference',
          },
        });
      }
    }
    addDatasetMetrics(semanticModel, prefix, mi);
  };
  // A 0.3 draft dataset may hold its own metrics. Each is a Metric item at its place under the
  // dataset, used by nothing but that dataset, so the graph, catalog and item editor show it.
  const addDatasetMetrics = (semanticModel: any, prefix: (string | number)[], mi: number) => {
    semanticModel.datasets.forEach((dataset: any, i: number) => {
      if (!Array.isArray(dataset.metrics)) return;
      const datasetId = [...prefix, 'datasets', i].join('/');
      dataset.metrics.forEach((metric: any, j: number) => {
        const path = [...prefix, 'datasets', i, 'metrics', j];
        const metricId = add(metric, path, 'Metric');
        edges.push({ id: `metric-${mi}-${i}-${j}-dataset`, source: datasetId, target: metricId, label: 'used by metric', data: { path, definition: metric, kind: 'Metric expression reference' } });
      });
    });
  };
  let kind: string;
  if (isMapping(data)) {
    kind = 'Ossie mappings';
    data.concept_mappings.forEach((m: any, i: number) => add(m, ['concept_mappings', i], 'Concept mapping'));
  } else if (data.kind === 'DataContract') {
    kind = 'ODCS';
    if (!data.apiVersion || !data.id || !data.version) throw Error('ODCS requires apiVersion, id and version');
    if (!Array.isArray(data.schema)) throw Error('ODCS requires a schema array');
    data.schema.forEach((x: any, i: number) => add(x, ['schema', i], 'Object'));
    for (const fk of odcsForeignKeys(data))
      edges.push({
        id: `fk-${edges.length}`,
        source: `schema/${fk.from}`,
        target: `schema/${fk.to}`,
        label: fk.label,
        data: { path: fk.path, definition: fk.definition, kind: 'Foreign key' },
      });
  } else if (Array.isArray(data.ontology)) {
    kind = 'Ossie ontology';
    data.ontology.forEach((x: any, i: number) => add(x, ['ontology', i], x.type ?? 'Concept'));
    const prefixes = prefixMap(data.prefixes);
    for (const entity of entities) {
      const iri = typeof entity.definition?.iri === 'string' ? expandIri(entity.definition.iri, prefixes) : null;
      if (iri && 'iri' in iri) entity.namespace = namespaceOf(iri.iri, prefixes);
    }
    const referenced = new Set<string>(
      data.ontology.flatMap((concept: any) => [...(concept.extends ?? []), ...(concept.relationships ?? []).flatMap((r: any) => (r.roles ?? []).map((role: any) => role.concept))]),
    );
    for (const name of referenced)
      if (OSSIE_BUILTINS.has(name) && !entities.some(e => e.name === name))
        entities.push({
          id: `builtin/${name}`,
          name,
          kind: 'Built-in concept',
          path: [],
          description: builtinConcept(name).description,
          fields: [],
          definition: builtinConcept(name),
          readOnlyForm: true,
        });
    const byName = new Map(entities.map(e => [e.name, e]));
    data.ontology.forEach((x: any, i: number) => {
      for (const [ri, relationship] of (x.relationships ?? []).entries())
        for (const role of relationship.roles ?? []) {
          const target = byName.get(role.concept);
          if (target)
            edges.push({
              id: `r-${i}-${edges.length}`,
              source: `ontology/${i}`,
              target: target.id,
              label: relationship.name,
              data: {
                path: ['ontology', i, 'relationships', ri],
                definition: relationship,
                kind: 'Ontology relationship',
              },
            });
        }
      for (const parent of x.extends ?? []) {
        const target = byName.get(parent);
        if (target)
          edges.push({
            id: `extends-${i}-${edges.length}`,
            source: `ontology/${i}`,
            target: target.id,
            label: 'extends',
            data: {
              path: ['ontology', i],
              definition: { name: 'extends', from: x.concept, to: parent },
              kind: 'Inheritance',
            },
          });
      }
    });
    // Consolidated layout: ontology_mappings embed a semantic model.
    (Array.isArray(data.ontology_mappings) ? data.ontology_mappings : []).forEach((om: any, i: number) => {
      if (om?.semantic_model && typeof om.semantic_model === 'object') addSemanticModel(om.semantic_model, ['ontology_mappings', i, 'semantic_model'], 100 + i);
    });
  } else {
    kind = 'Ossie semantic';
    const models = Array.isArray(data.semantic_model) ? data.semantic_model : [data];
    models.forEach((m: any, mi: number) => addSemanticModel(m, data.semantic_model ? ['semantic_model', mi] : [], mi));
  }
  let layout: string | undefined;
  if (kind === 'Ossie ontology' || kind === 'Ossie semantic' || kind === 'Ossie mappings') {
    if (Array.isArray(data.ontology_mappings) && data.ontology_mappings.length) {
      layout = 'embedded (deprecated)';
    } else {
      layout = 'split';
    }
  } else {
    layout = undefined;
  }
  const addressByPath = new Map<string, Address>();
  // Foreign keys require a document-wide traversal, so index their paths once per inspection.
  if (kind === 'ODCS') {
    for (const item of addressesOfModel(data)) addressByPath.set(item.path.join('/'), item.address);
  }
  const addressOf = (path: (string | number)[]) => {
    const key = path.join('/');
    const cached = addressByPath.get(key);
    if (cached) return cached;
    const address = addressAtModelPath(data, path);
    addressByPath.set(key, address);
    return address;
  };
  const addressedEntities: (StructuredEntity | BuiltinEntity)[] = entities.map(entity => {
    if (entity.id.startsWith('builtin/')) return entity as BuiltinEntity;
    const address = addressOf(entity.path);
    return Object.assign(entity, { address });
  });
  const addressedEdges: StructuredRelationship[] = edges.map(edge => {
    const address = addressOf(edge.data.path);
    return Object.assign(edge, { address });
  });
  return {
    kind,
    layout,
    name: data.name ?? data.semantic_model?.[0]?.name ?? 'Untitled',
    // Tessera additions create no item, edge or address: the format only says which rules judged the document.
    format: documentFormat(data) ?? { family: 'standard' as const },
    entities: addressedEntities,
    edges: addressedEdges,
    issues,
    document: data,
  };
}

/** Patches an entity description while preserving unrelated source text. */
export function editEntity(source: string, path: (string | number)[], description: string, filename = '') {
  return applyPatches(source, valuePatches(source, [...path, 'description'], description, filename));
}
