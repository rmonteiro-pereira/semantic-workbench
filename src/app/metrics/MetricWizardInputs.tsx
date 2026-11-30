import React from 'react';
import type { KpiSummary } from '../../server/agent/explain';
import type { Draft } from './metric-draft';
import type { Model } from './metric-wizard-model';
import type { WizardControls } from './metric-wizard-controls';
import { GRAINS, type KpiType } from '../../shared/metrics/extension';
import { typeLabel } from './format';
import { list } from './metric-draft';
import { snake } from './metric-wizard-model';
import { SqlField } from '../editor/SqlField';
const AGGREGATIONS = ['SUM', 'COUNT', 'COUNT DISTINCT', 'AVG', 'MIN', 'MAX'];
/** Renders the metric wizard inputs step. */
export function MetricInputsStep({
  existing,
  draft,
  model,
  fields,
  expression,
  metricOption,
  set,
  field,
  select,
}: {
  existing?: KpiSummary;
  draft: Draft;
  model?: Model;
  fields: string[];
  expression: string;
  metricOption: (name: string) => React.ReactNode;
  set: (patch: Partial<Draft>) => void;
  field: WizardControls['field'];
  select: WizardControls['select'];
}) {
  function changeLabel(event: React.ChangeEvent<HTMLInputElement>) {
    set({
      label: event.target.value,
      ...(draft.name === snake(draft.label) || !draft.name ? { name: snake(event.target.value) } : {}),
    });
  }
  function changeInputs(event: React.ChangeEvent<HTMLInputElement>) {
    set({
      inputs: event.target.value,
      ...(!draft.expression && draft.type !== 'derived' ? { expression: list(event.target.value)[0] ?? '' } : {}),
    });
  }
  return (
    <>
      {existing && (
        <div className="item-fields">
          {field('label', 'Label', <input aria-label="Label" value={draft.label} onChange={e => set({ label: e.target.value })} />)}
          {field('name', 'Name', <input aria-label="Name" value={draft.name} readOnly />, 'As written in the semantic model')}
          {field(
            'type',
            'Type',
            select({
              value: draft.type,
              onChange: v => set({ type: (v || 'simple') as KpiType }),
              options: (['simple', 'ratio', 'derived', 'cumulative', 'filtered'] as KpiType[]).map(kpiType => (
                <option key={kpiType} value={kpiType}>
                  {typeLabel[kpiType]}
                </option>
              )),
              aria: 'Metric type',
            }),
            existing.typeDeclared ? undefined : 'Read from the expression',
          )}
          {draft.type === 'ratio' && (
            <>
              {field(
                'numerator',
                'Numerator',
                select({ value: draft.numerator, onChange: v => set({ numerator: v }), options: model?.metrics.map(metricOption), aria: 'Numerator', empty: 'Choose…' }),
              )}
              {field(
                'denominator',
                'Denominator',
                select({ value: draft.denominator, onChange: v => set({ denominator: v }), options: model?.metrics.map(metricOption), aria: 'Denominator', empty: 'Choose…' }),
              )}
            </>
          )}
          {['derived', 'cumulative', 'filtered'].includes(draft.type) &&
            field('inputs', 'Input metrics', <input aria-label="Input metrics" value={draft.inputs} onChange={e => set({ inputs: e.target.value })} />, 'Metric names, separated by commas')}
          {field(
            'additivity',
            'Additivity',
            select({
              value: draft.additivity,
              onChange: v => set({ additivity: v }),
              options: ['additive', 'semi_additive', 'non_additive'].map(a => <option key={a}>{a}</option>),
              aria: 'Additivity',
              empty: 'From the type',
            }),
          )}
          <p className="wide formula-line">
            Expression (kept as written): <code>{expression || '—'}</code>
          </p>
        </div>
      )}
      {!existing && (
        <div className="item-fields">
          {field('label', 'Label', <input aria-label="Label" value={draft.label} onChange={changeLabel} placeholder="Vacancy rate" />)}
          {field('name', 'Name', <input aria-label="Name" value={draft.name} onChange={e => set({ name: e.target.value })} />, 'The metric name in the semantic model')}
          {field(
            'type',
            'Type',
            select({
              value: draft.type,
              onChange: v => set({ type: (v || 'simple') as KpiType }),
              options: (['simple', 'ratio', 'derived', 'cumulative', 'filtered'] as KpiType[]).map(kpiType => (
                <option key={kpiType} value={kpiType}>
                  {typeLabel[kpiType]}
                </option>
              )),
              aria: 'Metric type',
            }),
          )}
          {draft.type === 'simple' && (
            <>
              {field(
                'aggregation',
                'Aggregation',
                select({ value: draft.aggregation, onChange: v => set({ aggregation: v || 'SUM' }), options: AGGREGATIONS.map(a => <option key={a}>{a}</option>), aria: 'Aggregation' }),
              )}
              {field(
                'field',
                'Field',
                select({ value: draft.field, onChange: v => set({ field: v }), options: fields.map(f => <option key={f}>{f}</option>), aria: 'Field to aggregate', empty: 'Choose…' }),
              )}
            </>
          )}
          {draft.type === 'ratio' && (
            <>
              {field(
                'numerator',
                'Numerator',
                select({ value: draft.numerator, onChange: v => set({ numerator: v }), options: model?.metrics.map(metricOption), aria: 'Numerator', empty: 'Choose…' }),
              )}
              {field(
                'denominator',
                'Denominator',
                select({ value: draft.denominator, onChange: v => set({ denominator: v }), options: model?.metrics.map(metricOption), aria: 'Denominator', empty: 'Choose…' }),
                'Division by zero gives no value (NULLIF)',
              )}
            </>
          )}
          {['derived', 'cumulative', 'filtered'].includes(draft.type) && (
            <>
              {field('inputs', 'Input metrics', <input aria-label="Input metrics" list="kpi-metrics" value={draft.inputs} onChange={changeInputs} />, 'Metric names, separated by commas')}
              <datalist id="kpi-metrics">
                {model?.metrics.map(m => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              {field(
                'expression',
                'Expression',
                <SqlField ariaLabel="Expression" dialect="ANSI_SQL" rows={2} value={draft.expression} onChange={v => set({ expression: v })} />,
                'ANSI SQL over the input metrics; warnings never block',
                true,
              )}
            </>
          )}
          {draft.type === 'cumulative' && (
            <>
              {field(
                'window',
                'Window',
                select({ value: draft.window, onChange: v => set({ window: v }), options: ['to_date', 'rolling', 'all'].map(w => <option key={w}>{w}</option>), aria: 'Window' }),
              )}
              {field(
                'windowGrain',
                'Window grain',
                select({ value: draft.windowGrain, onChange: v => set({ windowGrain: v }), options: GRAINS.map(g => <option key={g}>{g}</option>), aria: 'Window grain' }),
              )}
              {draft.window === 'rolling' && field('windowLength', 'Length', <input aria-label="Window length" value={draft.windowLength} onChange={e => set({ windowLength: e.target.value })} />)}
            </>
          )}
          {draft.type === 'filtered' && (
            <>
              {field(
                'filterField',
                'Filter field',
                select({ value: draft.filterField, onChange: v => set({ filterField: v }), options: fields.map(f => <option key={f}>{f}</option>), aria: 'Filter field' }),
              )}
              {field(
                'filterOperator',
                'Operator',
                select({
                  value: draft.filterOperator,
                  onChange: v => set({ filterOperator: v }),
                  options: ['equals', 'not_equals', 'in', 'not_in', 'gt', 'gte', 'lt', 'lte', 'is_null', 'is_not_null'].map(o => <option key={o}>{o}</option>),
                  aria: 'Filter operator',
                }),
              )}
              {field('filterValue', 'Value', <input aria-label="Filter value" value={draft.filterValue} onChange={e => set({ filterValue: e.target.value })} />)}
            </>
          )}
          {field(
            'additivity',
            'Additivity',
            select({
              value: draft.additivity,
              onChange: v => set({ additivity: v }),
              options: ['additive', 'semi_additive', 'non_additive'].map(a => <option key={a}>{a}</option>),
              aria: 'Additivity',
              empty: 'From the type',
            }),
            draft.type === 'ratio' ? 'A ratio is never summed across groups' : undefined,
          )}
          {field('description', 'Description', <textarea aria-label="Description" rows={2} value={draft.description} onChange={e => set({ description: e.target.value })} />, undefined, true)}
          <p className="wide formula-line">
            Expression: <code>{expression || '—'}</code>
          </p>
        </div>
      )}
    </>
  );
}
