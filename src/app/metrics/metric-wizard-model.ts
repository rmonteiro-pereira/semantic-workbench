import type { KpiSummary } from '../../server/agent/explain';
import type { Doc } from '../projects/api';
import { validateInput } from '../../shared/validation/input';
import { semanticModelPrefix, type Path } from '../../shared/edit/item-model';
import { VENDOR, readMetricExtension } from '../../shared/metrics/extension';
import { list, type Draft, extensionFor } from './metric-draft';
/** Prefills editable attributes from an existing metric. */
export function prefill(kpiSummary: KpiSummary): Partial<Draft> {
  const agg = aggregationOf(kpiSummary.expression);
  return {
    file: kpiSummary.file,
    name: kpiSummary.name,
    label: kpiSummary.label,
    description: kpiSummary.description ?? '',
    type: kpiSummary.type,
    expression: kpiSummary.expression ?? '',
    inputs: kpiSummary.inputs.join(', '),
    ...(kpiSummary.type === 'ratio' ? { numerator: kpiSummary.inputs[0] ?? '', denominator: kpiSummary.inputs[1] ?? '' } : {}),
    ...(agg ? { aggregation: agg.aggregation, field: agg.field } : {}),
    measures: kpiSummary.concepts.find(c => c.role === 'measures')?.concept ?? '',
    of: kpiSummary.concepts.find(c => c.role === 'of')?.concept ?? '',
    unit: kpiSummary.unit ?? '',
    format: kpiSummary.format ?? '',
  };
}
/** A semantic model available to the metric wizard. */
export type Model = {
  file: string;
  path: Path;
  name: string;
  datasets: { name: string; fields: string[] }[];
  metrics: string[];
};
/** Derives the default metric name from its label. */
export const snake = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^(\d)/, '_$1');
/** Lists semantic models and their available fields and metrics. */
export function modelsOf(docs: Doc[]): Model[] {
  return docs.flatMap(projectDoc => {
    const input = validateInput(projectDoc.source, projectDoc.filename);
    if (!input.valid || !('document' in input.model)) return [];
    const doc = input.model.document;
    const prefix = semanticModelPrefix(doc);
    if (!prefix) return [];
    const semanticModel = prefix.reduce((x: any, k) => x?.[k], doc);
    if (!semanticModel || !Array.isArray(semanticModel.datasets)) return [];
    return [
      {
        file: projectDoc.path,
        path: prefix,
        name: String(semanticModel.name ?? projectDoc.path),
        datasets: semanticModel.datasets.map((ds: any) => ({
          name: ds.name,
          fields: (ds.fields ?? []).map((f: any) => f.name),
        })),
        metrics: (semanticModel.metrics ?? []).map((x: any) => x.name),
      },
    ];
  });
}
/** Lists the declared ontology concepts available for a binding. */
export const conceptsOf = (docs: Doc[]) =>
  [
    ...new Set(
      docs.flatMap(doc => {
        const input = validateInput(doc.source, doc.filename);
        return input.valid && 'document' in input.model && Array.isArray(input.model.document.ontology) ? input.model.document.ontology.map((c: any) => c?.concept).filter(Boolean) : [];
      }),
    ),
  ].sort() as string[];
// An existing metric keeps its name and expression. Only workbench attributes and a missing
// concept binding are added.
const aggregationOf = (expression = '') => {
  const match = /^\s*(SUM|COUNT|AVG|MIN|MAX)\s*\(\s*(DISTINCT\s+)?([^()]+?)\s*\)\s*$/i.exec(expression);
  return match
    ? {
        aggregation: match[1].toUpperCase() === 'COUNT' && match[2] ? 'COUNT DISTINCT' : match[1].toUpperCase(),
        field: match[3],
      }
    : null;
};
/** Returns the findings that block a wizard step. */
export function metricStepProblems(
  i: number,
  draft: Draft,
  model: Model | undefined,
  existing: KpiSummary | undefined,
  expression: string,
  extension: ReturnType<typeof extensionFor>,
): WizardProblem[] {
  const out: WizardProblem[] = [];
  if (i === 1 && !model) out.push({ field: 'file', message: 'Choose the semantic model that holds the data.' });
  if (i === 2) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(draft.name)) out.push({ field: 'name', message: 'Give the metric a name of letters, digits and underscores.' });
    else if (!existing && model?.metrics.includes(draft.name)) out.push({ field: 'name', message: `${draft.name} already exists in ${model.name}.` });
    if (!draft.label.trim()) out.push({ field: 'label', message: 'Give the metric a label people will read.' });
  }
  if (i === 2 && !existing) {
    if (draft.type === 'simple' && !draft.field) out.push({ field: 'field', message: 'Choose the field to aggregate.' });
    if (draft.type === 'ratio' && (!draft.numerator || !draft.denominator)) out.push({ field: 'numerator', message: 'Choose the numerator and the denominator.' });
    if (draft.type === 'ratio' && draft.numerator && draft.numerator === draft.denominator) out.push({ field: 'denominator', message: 'Numerator and denominator must differ.' });
    if (['derived', 'cumulative', 'filtered'].includes(draft.type) && !list(draft.inputs).length) out.push({ field: 'inputs', message: 'Choose the input metrics.' });
    if (['derived', 'cumulative', 'filtered'].includes(draft.type) && !expression) out.push({ field: 'expression', message: 'Write the expression over the input metrics.' });
    if (draft.type === 'filtered' && !draft.filterField) out.push({ field: 'filterField', message: 'Choose the filter field.' });
  }
  if (i === 3 && draft.timeDimension && !/^[^.\s]+\.[^.\s]+$/.test(draft.timeDimension)) out.push({ field: 'timeDimension', message: 'The time dimension is a dataset.field.' });
  if (i === 3 && draft.minGrain && draft.grains.length && !draft.grains.includes(draft.minGrain)) out.push({ field: 'grains', message: 'The allowed grains must include the minimum grain.' });
  if (i === 4 && draft.direction && (draft.target.trim() === '' || Number.isNaN(Number(draft.target)))) out.push({ field: 'target', message: 'The target is a number.' });
  if (i === 4 && [draft.warning, draft.critical].some(v => v.trim() !== '' && Number.isNaN(Number(v)))) out.push({ field: 'warning', message: 'Thresholds are numbers.' });
  if (i === 5 && !draft.owner.trim()) out.push({ field: 'owner', message: 'Name the owner who answers for this metric.' });
  if (i >= 2 && i <= 5) {
    const checked = readMetricExtension({
      custom_extensions: [
        {
          vendor_name: VENDOR,
          data: JSON.stringify({ schema: 'semantic-workbench/metric/v1', ...extension }),
        },
      ],
    });
    if (i === 5) out.push(...checked.issues.map(issue => ({ field: 'status' as const, message: issue.message })));
  }
  return out;
}
/** A draft field with a finding that prevents advancing. */
export type WizardProblem = { field: keyof Draft; message: string };
