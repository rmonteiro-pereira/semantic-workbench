import type { KpiSummary } from '../../server/agent/explain';
import type { Draft } from './metric-draft';
import type { Model } from './metric-wizard-model';
import type { WizardControls } from './metric-wizard-controls';
import { AlertTriangle } from 'lucide-react';
import { GRAINS } from '../../shared/metrics/extension';
import { STATUSES } from '../../shared/edit/item-model';
import { OwnerInput } from './OwnerInput';

/** Renders the metric wizard concept step. */
export function MetricConceptStep({
  draft,
  bound,
  existing,
  concepts,
  set,
  field,
}: {
  draft: Draft;
  bound: boolean;
  existing?: KpiSummary;
  concepts: string[];
  set: (patch: Partial<Draft>) => void;
  field: WizardControls['field'];
}) {
  return (
    <>
      {bound && (
        <p>
          {existing!.label} is already bound: it measures <strong>{draft.measures || '—'}</strong>
          {draft.of && (
            <>
              {' '}
              of <strong>{draft.of}</strong>
            </>
          )}
          . The binding stays as it is.
        </p>
      )}
      {!bound && (
        <>
          <p>Which business concept does this metric measure, and what is it about? The binding is stored in the project's mapping document.</p>
          <div className="item-fields">
            {field(
              'measures',
              'Business concept',
              <input list="kpi-concepts" aria-label="Concept measured" value={draft.measures} onChange={e => set({ measures: e.target.value })} placeholder="Concept name" />,
              'The concept this metric measures. Leave empty to save the metric without one.',
            )}
            {field(
              'of',
              'Computed per',
              <input list="kpi-concepts" aria-label="Concept it is about" value={draft.of} onChange={e => set({ of: e.target.value })} placeholder="Entity name" />,
              'Optional. The entity the value is computed for, such as Property.',
            )}
            <datalist id="kpi-concepts">
              {concepts.map(c => (
                <option key={c} value={c} />
              ))}
            </datalist>
            {draft.measures && !concepts.includes(draft.measures) && (
              <p className="item-note wide">
                <AlertTriangle size={13} />
                {draft.measures} is not a concept of the project's ontology; the metric will show a finding until it exists.
              </p>
            )}
          </div>
        </>
      )}
    </>
  );
}
/** Renders the metric wizard data step. */
export function MetricDataStep({
  existing,
  draft,
  model,
  models,
  dataSearch,
  setDataSearch,
  set,
  field,
  select,
}: {
  existing?: KpiSummary;
  draft: Draft;
  model?: Model;
  models: Model[];
  dataSearch: string;
  setDataSearch: (value: string) => void;
  set: (patch: Partial<Draft>) => void;
  field: WizardControls['field'];
  select: WizardControls['select'];
}) {
  return (
    <>
      {
        <>
          <p>The semantic model whose datasets and metrics this metric reads.</p>
          <div className="item-fields">
            {existing ? (
              <p className="wide">
                {existing.model} ({existing.file})
              </p>
            ) : (
              field(
                'file',
                'Semantic model',
                select({
                  value: draft.file,
                  onChange: v => set({ file: v, field: '', numerator: '', denominator: '', inputs: '' }),
                  options: models.map(modelOption => (
                    <option key={modelOption.file + modelOption.path.join('/')} value={modelOption.file}>
                      {modelOption.name} ({modelOption.file})
                    </option>
                  )),
                  aria: 'Semantic model',
                  empty: 'Choose…',
                }),
                undefined,
                true,
              )
            )}
            {model && (
              <div className="wide wizard-data">
                <p>
                  {model.datasets.length} datasets · {model.metrics.length} metrics
                </p>
                <label>
                  Find datasets or metrics
                  <input type="search" value={dataSearch} onChange={event => setDataSearch(event.target.value)} />
                </label>
                <ul aria-label="Available datasets and metrics">
                  {[...model.datasets.map(dataset => ({ name: dataset.name, kind: 'Dataset' })), ...model.metrics.map(name => ({ name, kind: 'Metric' }))]
                    .filter(item => item.name.toLowerCase().includes(dataSearch.toLowerCase()))
                    .map(item => (
                      <li key={`${item.kind}:${item.name}`}>
                        <span>{item.name}</span>
                        <small>{item.kind}</small>
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </div>
        </>
      }
    </>
  );
}
/** Renders the metric wizard time step. */
export function MetricTimeStep({
  draft,
  fields,
  set,
  field,
  select,
  multi,
}: {
  draft: Draft;
  fields: string[];
  set: (patch: Partial<Draft>) => void;
  field: WizardControls['field'];
  select: WizardControls['select'];
  multi: WizardControls['multi'];
}) {
  return (
    <>
      {
        <div className="item-fields">
          {field(
            'timeDimension',
            'Time dimension',
            select({ value: draft.timeDimension, onChange: v => set({ timeDimension: v }), options: fields.map(f => <option key={f}>{f}</option>), aria: 'Time dimension', empty: 'None' }),
            'The date field the metric is reported over',
          )}
          {field('minGrain', 'Minimum grain', select({ value: draft.minGrain, onChange: v => set({ minGrain: v }), options: GRAINS.map(g => <option key={g}>{g}</option>), aria: 'Minimum grain' }))}
          {field(
            'grains',
            'Allowed grains',
            multi(draft.grains, [...GRAINS], v => set({ grains: v }), 'Allowed grains'),
            undefined,
            true,
          )}
          {field(
            'dimensions',
            'Breakdowns',
            multi(draft.dimensions, fields, v => set({ dimensions: v }), 'Breakdowns'),
            'Fields the metric may be broken down by',
            true,
          )}
        </div>
      }
    </>
  );
}
/** Renders the metric wizard target step. */
export function MetricTargetStep({ draft, set, field, select }: { draft: Draft; set: (patch: Partial<Draft>) => void; field: WizardControls['field']; select: WizardControls['select'] }) {
  return (
    <>
      {
        <div className="item-fields">
          {field(
            'direction',
            'Direction',
            select({
              value: draft.direction,
              onChange: v => set({ direction: v }),
              options: [
                ['higher_is_better', 'Higher is better'],
                ['lower_is_better', 'Lower is better'],
              ].map(([optionValue, optionLabel]) => (
                <option key={optionValue} value={optionValue}>
                  {optionLabel}
                </option>
              )),
              aria: 'Target direction',
              empty: 'No target',
            }),
          )}
          {field('target', 'Target', <input aria-label="Target value" inputMode="decimal" value={draft.target} onChange={e => set({ target: e.target.value })} disabled={!draft.direction} />)}
          {field('targetGrain', 'Per', select({ value: draft.targetGrain, onChange: v => set({ targetGrain: v }), options: GRAINS.map(g => <option key={g}>{g}</option>), aria: 'Target grain' }))}
          {field(
            'warning',
            'Warning at',
            <input aria-label="Warning threshold" inputMode="decimal" value={draft.warning} onChange={e => set({ warning: e.target.value })} disabled={!draft.direction} />,
          )}
          {field(
            'critical',
            'Critical at',
            <input aria-label="Critical threshold" inputMode="decimal" value={draft.critical} onChange={e => set({ critical: e.target.value })} disabled={!draft.direction} />,
          )}
        </div>
      }
    </>
  );
}
/** Renders the metric wizard governance step. */
export function MetricGovernanceStep({
  project,
  draft,
  existing,
  set,
  field,
  select,
}: {
  project: string;
  draft: Draft;
  existing?: KpiSummary;
  set: (patch: Partial<Draft>) => void;
  field: WizardControls['field'];
  select: WizardControls['select'];
}) {
  return (
    <>
      {
        <div className="item-fields">
          {field(
            'owner',
            'Owner',
            <OwnerInput project={project} value={draft.owner} onChange={owner => set({ owner })} verified={draft.owner === existing?.owner ? existing?.ownerVerified : undefined} />,
          )}
          {field('steward', 'Steward', <input aria-label="Steward" value={draft.steward} onChange={e => set({ steward: e.target.value })} />)}
          {field(
            'status',
            'Status',
            select({ value: draft.status, onChange: v => set({ status: v || 'proposed' }), options: STATUSES.slice(0, 2).map(s => <option key={s}>{s}</option>), aria: 'Status' }),
            'A new metric is a draft or proposed for review',
          )}
          {field('unit', 'Unit', <input aria-label="Unit" value={draft.unit} onChange={e => set({ unit: e.target.value })} placeholder="ratio, m², BRL" />)}
          {field('format', 'Format', <input aria-label="Format" value={draft.format} onChange={e => set({ format: e.target.value })} placeholder="0.0%" />)}
        </div>
      }
    </>
  );
}
