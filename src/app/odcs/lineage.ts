/** Builds column-level lineage from declared names and parsed expressions without fetching or
 * running data. */
import { lineageAddresses } from './lineage-addresses';
import { odcsForeignKeys } from '../../shared/odcs/foreign-keys';
import { ansiExpression, expressionRefs, metricDependencies } from '../../shared/metrics/deps';
import { readMetricExtension } from '../../shared/metrics/extension';
// Shared readers for the column-level lineage below: semantic models in a project file, physical
// names of objects and columns. Matching is by declared names and parsed expressions only.
const list = (value: unknown): any[] => {
  if (Array.isArray(value)) {
    return value;
  }
  if (value === undefined || value === null) {
    return [];
  }
  return [value];
};
const isObject = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
// Semantic models in a file: flat, legacy `semantic_model` lists, and models embedded in a
// consolidated ontology's `ontology_mappings`.
function models(projectFile: ProjectFile): { file: string; key: string; model: any }[] {
  const data = projectFile.data;
  if (!isObject(data) || data.kind === 'DataContract') return [];
  if (Array.isArray(data.ontology))
    return list(data.ontology_mappings).flatMap((om: any, i: number) => (isObject(om?.semantic_model) ? [{ file: projectFile.path, key: `ontology_mappings/${i}`, model: om.semantic_model }] : []));
  if (Array.isArray(data.datasets)) return [{ file: projectFile.path, key: '', model: data }];
  return list(data.semantic_model).flatMap((m: any, i: number) => (isObject(m) && Array.isArray(m.datasets) ? [{ file: projectFile.path, key: `semantic_model/${i}`, model: m }] : []));
}
const physical = (o: any) => (typeof o?.physicalName === 'string' ? o.physicalName : String(o?.name));
const columnOf = (p: any) => (typeof p?.physicalName === 'string' ? p.physicalName : String(p?.name));

// Edges follow referenced key → foreign key → semantic field → metric → dependent metric. Cards
// include contract objects, semantic datasets, metrics and external stubs. Matching uses declared
// names and parsed expressions; nothing is fetched or executed.
import { odcsExternalForeignKeys } from '../../shared/odcs/foreign-keys';
import { flattenProperties } from './odcs-diff';
import { propertyBadges, badge } from '../components/PropertyBadges';
import type { ProjectFile, LineageGraph, LineageCard, ColumnEdge } from './lineage-types';
import { columnOwner } from './lineage-nodes';
export * from './lineage-types';
export { cardOfNode, nodeName, nodeLabel, foreignKeyHop, hopSentence, type ForeignKeyHop } from './lineage-nodes';
export * from './lineage-traversal';
export * from './lineage-presentation';
// A semantic dataset with the table's own name whose every field is one of the table's columns,
// unchanged, is a copy of that table. Drawing it as a second card joined 1:1 doubles every table
// and every line, so the table card stands for both. Returns field → property name, or null when
// the dataset renames, computes or adds anything.
function copiedColumns(dataset: any, table: any): Map<string, string> | null {
  const sameName = String(dataset.name).toLowerCase();
  if (sameName !== String(table.name).toLowerCase() && sameName !== physical(table).toLowerCase()) return null;
  const properties = new Map(
    list(table.properties)
      .filter(isObject)
      .map((property: any) => [columnOf(property), String(property.name)]),
  );
  const fields = list(dataset.fields).filter(isObject);
  if (!fields.length) return null;
  const copied = new Map<string, string>();
  for (const field of fields) {
    const name = String(field.name);
    const expression = ansiExpression(field)?.trim();
    const property = properties.get(name);
    if (!property || (expression && expression !== name)) return null;
    copied.set(name, property);
  }
  return copied;
}
// The table card stands for the copying dataset: one badge, and the copied columns so the
// property lineage can still name the dataset's fields.
function markCopy(table: LineageCard, dataset: string, columns: string[]) {
  if (!table.badges?.some(existing => existing.kind === 'semantic')) table.badges = [...(table.badges ?? []), badge('semantic')];
  table.copies = [...(table.copies ?? []), { dataset, columns }];
}
/** Builds column dependencies from declared contract references and parsed model expressions. */
export function buildLineage(files: ProjectFile[], contractPath: string, revision = ''): LineageGraph {
  const contract = files.find(f => f.path === contractPath)?.data;
  const schema = list(contract?.schema);
  const addresses = lineageAddresses(files, contractPath);
  const objectAddress = (file: string, name: string) => addresses.item(file, 'object', '', name);
  const datasetAddress = (file: string, scope: string, name: string) => addresses.item(file, 'dataset', scope, name);
  const metricAddress = (file: string, scope: string, name: string) => addresses.item(file, 'metric', scope, name);
  const columnAddress = addresses.column;
  const cards = new Map<string, LineageCard>();
  const edges: ColumnEdge[] = [];
  const seen = new Set<string>();
  const edge = (columnEdge: ColumnEdge) => {
    const key = `${columnEdge.from}>${columnEdge.to}>${columnEdge.kind}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push(columnEdge);
  };
  const keys = odcsForeignKeys(contract);
  // Foreign-key targets per object column, for FK badges.
  const fkTargets = new Map<string, string[]>();
  for (const foreignKey of keys)
    foreignKey.fromColumns.forEach((fromColumn, i) => {
      const id = columnAddress(objectAddress(contractPath, String(schema[foreignKey.from]?.name)), fromColumn);
      const target = `${schema[foreignKey.to]?.name}.${foreignKey.toColumns[i]}`;
      fkTargets.set(id, [...(fkTargets.get(id) ?? []), target]);
    });
  schema.forEach((schemaObject: any) => {
    if (!isObject(schemaObject)) return;
    const id = objectAddress(contractPath, String(schemaObject.name));
    const columns = flattenProperties(schemaObject.properties).map(flat => {
      const cid = addresses.property(flat.property);
      const fk = fkTargets.get(cid);
      let type: string | undefined;
      if (typeof flat.property.logicalType === 'string') {
        type = flat.property.logicalType;
      } else if (typeof flat.property.physicalType === 'string') {
        type = flat.property.physicalType;
      }
      return {
        id: cid,
        path: flat.path,
        type,
        badges: propertyBadges(flat.property, fk),
        ...(fk ? { fk } : {}),
      };
    });
    cards.set(id, {
      id,
      kind: 'object',
      label: String(schemaObject.name),
      file: contractPath,
      detail: physical(schemaObject),
      columns,
    });
  });
  // Referenced (parent) column → referencing (child) column , pairwise by position.
  for (const foreignKey of keys) {
    const parent = objectAddress(contractPath, String(schema[foreignKey.to]?.name));
    const child = objectAddress(contractPath, String(schema[foreignKey.from]?.name));
    foreignKey.fromColumns.forEach((fromColumn, i) =>
      edge({
        from: columnAddress(parent, foreignKey.toColumns[i]),
        to: columnAddress(child, fromColumn),
        kind: 'foreign-key',
        source: { file: contractPath, path: foreignKey.path },
        label: foreignKey.label,
      }),
    );
  }
  for (const x of odcsExternalForeignKeys(contract)) {
    const id = `external:${x.reference}`;
    if (!cards.has(id))
      cards.set(id, {
        id,
        kind: 'external',
        label: x.reference,
        file: x.reference.split('#')[0],
        detail: 'Reference to another contract; not resolved',
        columns: [],
      });
    const child = objectAddress(contractPath, String(schema[x.from]?.name));
    for (const fromColumn of x.fromColumns)
      edge({
        from: id,
        to: columnAddress(child, fromColumn),
        kind: 'foreign-key',
        source: { file: contractPath, path: x.path },
      });
  }
  // Declared transforms: source objects → the property (card to column).
  schema.forEach((schemaObject: any, i: number) => {
    if (!isObject(schemaObject)) return;
    const id = objectAddress(contractPath, String(schemaObject.name));
    const walk = (props: unknown, prefix: string, path: (string | number)[]) =>
      list(props).forEach((property: any, j: number) => {
        if (!isObject(property)) return;
        const at = prefix + String(property.name);
        const pp = [...path, 'properties', j];
        for (const src of list(property.transformSourceObjects).filter((s: unknown): s is string => typeof s === 'string')) {
          const match = schema.find((x: any) => isObject(x) && (x.name === src || physical(x) === src));
          let from: string;
          if (match) from = objectAddress(contractPath, String(match.name));
          else {
            from = `external:${src}`;
            if (!cards.has(from))
              cards.set(from, {
                id: from,
                kind: 'external',
                label: src,
                file: '',
                detail: 'Declared transform source; not in this contract',
                columns: [],
              });
          }
          edge({
            from,
            to: columnAddress(id, at),
            kind: 'transform',
            source: { file: contractPath, path: [...pp, 'transformSourceObjects'] },
            label: 'declared transform',
          });
        }
        walk(property.properties, at + '.', pp);
      });
    walk(schemaObject.properties, '', ['schema', i]);
  });
  // Semantic models: datasets whose `source` is an object's physical name or name.
  let unmatched = 0;
  const metricEdges: {
    from: string;
    to: string;
    source: { file: string; path: (string | number)[] };
  }[] = [];
  for (const projectFile of files)
    for (const { file, key, model } of models(projectFile)) {
      const datasets = list(model.datasets).filter(isObject);
      const metrics = list(model.metrics).filter(isObject);
      const names = new Set<string>(metrics.map((m: any) => m.name).filter((n: unknown) => typeof n === 'string'));
      const base = key ? key.split('/').map(s => (/^\d+$/.test(s) ? Number(s) : s)) : [];
      const metricCard = (metric: any) => {
        const id = metricAddress(file, key, String(metric.name));
        if (!cards.has(id)) {
          const ext = readMetricExtension(metric).value;
          cards.set(id, {
            id,
            kind: 'metric',
            label: String(ext?.label ?? metric.name),
            file,
            detail: ansiExpression(metric),
            columns: [],
            governed: !!ext,
          });
        }
        return id;
      };
      const fieldColumns = new Map<string, string>();
      datasets.forEach((dataset: any, di: number) => {
        const source = list(dataset.source)[0];
        const readers = schema.filter((o: any) => isObject(o) && (physical(o) === source || o.name === source));
        if (!readers.length) {
          unmatched++;
          return;
        }
        const copied = readers.length === 1 ? copiedColumns(dataset, readers[0]) : null;
        if (copied) {
          const objId = objectAddress(contractPath, String(readers[0].name));
          const table = cards.get(objId);
          if (table) markCopy(table, String(dataset.name), [...copied.values()]);
          for (const [field, property] of copied) fieldColumns.set(`${dataset.name}.${field}`, columnAddress(objId, property));
          return;
        }
        const id = datasetAddress(file, key, String(dataset.name));
        const pk = new Set(list(dataset.primary_key).map(String));
        const fields = list(dataset.fields).filter(isObject);
        cards.set(id, {
          id,
          kind: 'dataset',
          label: String(dataset.name),
          file,
          detail: String(source),
          columns: fields.map((fd: any) => ({
            id: columnAddress(id, String(fd.name)),
            path: String(fd.name),
            type: typeof fd.datatype === 'string' ? fd.datatype : undefined,
            badges: pk.has(String(fd.name)) ? [badge('pk')] : [],
          })),
        });
        const ambiguous = readers.length > 1;
        for (const reader of readers) {
          const objId = objectAddress(contractPath, String(reader.name));
          const props = new Map(
            list(reader.properties)
              .filter(isObject)
              .map((p: any) => [columnOf(p), String(p.name)]),
          );
          fields.forEach((fd: any, fi: number) => {
            const sql = ansiExpression(fd);
            const cols = sql ? [...new Set(expressionRefs(sql).map(r => r.column))] : [String(fd.name)];
            for (const col of cols) {
              const propertyName = props.get(col);
              if (propertyName)
                edge({
                  from: columnAddress(objId, propertyName),
                  to: columnAddress(id, String(fd.name)),
                  kind: 'reads',
                  source: { file, path: [...base, 'datasets', di, 'fields', fi] },
                  ...(ambiguous ? { ambiguous: true } : {}),
                });
            }
          });
        }
        fields.forEach((fd: any) => fieldColumns.set(`${dataset.name}.${fd.name}`, columnAddress(id, String(fd.name))));
      });
      // Field → metric (aggregates); metric → metric (uses).
      metrics.forEach((metric: any, mi: number) => {
        const sql = ansiExpression(metric) ?? '';
        const refs = expressionRefs(sql);
        for (const ref of refs) {
          let fieldColumn: string | undefined;
          if (ref.table !== null) {
            fieldColumn = fieldColumns.get(`${ref.table}.${ref.column}`);
          } else if (datasets.length === 1 && !names.has(ref.column)) {
            fieldColumn = fieldColumns.get(`${datasets[0].name}.${ref.column}`);
          } else {
            fieldColumn = undefined;
          }
          if (fieldColumn)
            edge({
              from: fieldColumn,
              to: metricCard(metric),
              kind: 'aggregates',
              source: { file, path: [...base, 'metrics', mi] },
            });
        }
        for (const dep of metricDependencies(sql, names))
          metricEdges.push({
            from: metricAddress(file, key, dep),
            to: metricAddress(file, key, String(metric.name)),
            source: { file, path: [...base, 'metrics', mi] },
          });
      });
      // Metrics on metrics: only those whose dependency is already part of the lineage, to any
      // depth.
      let added = true;
      while (added) {
        added = false;
        for (const metricEdge of metricEdges)
          if (cards.has(metricEdge.from) && !seen.has(`${metricEdge.from}>${metricEdge.to}>uses`)) {
            const metric = metrics.find((x: any) => metricAddress(file, key, String(x.name)) === metricEdge.to);
            if (!metric) continue;
            metricCard(metric);
            edge({ ...metricEdge, kind: 'uses' });
            added = true;
          }
      }
    }
  const lineageGraph: LineageGraph = {
    contract: contractPath,
    cards,
    edges,
    revision,
    unmatchedDatasets: unmatched,
  };
  const owners = new Map<string, string>();
  for (const card of cards.values()) for (const col of card.columns) owners.set(col.id, card.id);
  columnOwner.set(lineageGraph, owners);
  return lineageGraph;
}
