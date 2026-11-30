import { prefill, modelsOf, conceptsOf, metricStepProblems } from './metric-wizard-model';
import { wizardControls } from './metric-wizard-controls';
import { MetricConceptStep, MetricDataStep, MetricTimeStep, MetricTargetStep, MetricGovernanceStep } from './MetricWizardSteps';
import { MetricInputsStep } from './MetricWizardInputs';
/** Validates metric creation step by step and previews the server's plan without executing SQL. */
import { WizardStepper } from '../projects/WizardStepper';
import { CompositionTree } from './Explanation';
import { useEffect, useMemo, useState } from 'react';

import type { KpiExplanation, KpiSummary } from '../../server/agent/explain';
import { Modal } from '../projects/Modal';

import { api, StaleSave, type Doc, type KpiSaveRequest } from '../projects/api';

import { type Path } from '../../shared/edit/item-model';

import { expressionFor, extensionFor, type Draft } from './metric-draft';
import '../edit/edit.css';

import { SqlCode } from '../sql/SqlCode';

// Each step must validate before advancing; the server’s SQL preview is never executed. Save
// writes the metric and its extension to the model and its concept binding to the mapping.
const STEPS = ['Concept', 'Data', 'Type and inputs', 'Time and breakdowns', 'Targets', 'Governance', 'Explanation and SQL', 'Save'] as const;
/** Collects and validates a metric definition or adds attributes to an existing metric. */
export function MetricWizard({
  project,
  docs,
  kpis,
  onClose,
  onSaved,
  existing,
}: {
  project: string;
  docs: Doc[];
  kpis: KpiSummary[];
  onClose: () => void;
  onSaved: (file: string, modelPath: Path, name: string) => void;
  existing?: KpiSummary;
}) {
  const models = useMemo(() => modelsOf(docs), []);
  const concepts = useMemo(() => conceptsOf(docs), []);
  const [step, setStep] = useState(0);
  const [dataSearch, setDataSearch] = useState('');
  const [done, setDone] = useState(0);
  const [draft, setDraft] = useState<Draft>({
    measures: '',
    of: '',
    file: models[0]?.file ?? '',
    name: '',
    label: '',
    description: '',
    type: 'ratio',
    aggregation: 'SUM',
    field: '',
    numerator: '',
    denominator: '',
    inputs: '',
    expression: '',
    window: 'to_date',
    windowLength: '',
    windowGrain: '',
    filterField: '',
    filterOperator: 'equals',
    filterValue: '',
    additivity: '',
    timeDimension: '',
    minGrain: 'month',
    grains: ['month', 'quarter', 'year'],
    dimensions: [],
    direction: '',
    target: '',
    targetGrain: 'month',
    warning: '',
    critical: '',
    owner: '',
    steward: '',
    status: 'proposed',
    unit: '',
    format: '',
    ...(existing ? prefill(existing) : {}),
  });
  const set = (patch: Partial<Draft>) => {
    setDraft(x => ({ ...x, ...patch }));
    setPreview(null);
  };
  const model = models.find(m => m.file === draft.file);
  const fields = model?.datasets.flatMap(ds => ds.fields.map(f => `${ds.name}.${f}`)) ?? [];
  const labelOf = (name: string) => kpis.find(k => k.name === name && k.file === draft.file)?.label;
  const metricOption = (name: string) => (
    <option key={name} value={name}>
      {labelOf(name) ? `${labelOf(name)} (${name})` : name}
    </option>
  );
  // An existing metric keeps its expression; one already bound to concepts keeps its binding.
  const bound = !!existing?.concepts.length;
  const expression = existing ? (existing.expression ?? '') : expressionFor(draft);
  const extension = extensionFor(draft);
  const request: KpiSaveRequest = {
    semanticPath: draft.file,
    modelPath: existing ? existing.modelPath : model?.path,
    ...(existing ? { existing: true } : {}),
    metric: {
      name: draft.name,
      expression,
      ...(draft.description.trim() ? { description: draft.description.trim() } : {}),
    },
    extension,
    ...(draft.measures && !bound ? { binding: { measures: draft.measures, ...(draft.of ? { of: draft.of } : {}) } } : {}),
  };
  const problems = (index: number) => metricStepProblems(index, draft, model, existing, expression, extension);
  const blocking = problems(step);
  const [preview, setPreview] = useState<{
    changes: { path: string; created: boolean; added: string[]; removed: string[] }[];
    explanation: KpiExplanation;
  } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (step !== 6 || preview) return;
    setBusy(true);
    setError('');
    api
      .previewKpi(project, request)
      .then(p => {
        setPreview(p);
        setBusy(false);
      })
      .catch(e => {
        setError(e.message);
        setBusy(false);
      });
  }, [step]);
  async function save() {
    setBusy(true);
    setError('');
    try {
      const baseHashes = Object.fromEntries(docs.map(x => [x.path, x.hash]));
      await api.saveKpi(project, { ...request, baseHashes });
      onSaved(draft.file, model!.path, draft.name);
    } catch (error) {
      setError(error instanceof StaleSave ? 'Not saved: a file of the project changed meanwhile. Close the wizard and start again.' : (error as Error).message);
      setBusy(false);
    }
  }
  const go = (i: number) => {
    setStep(i);
    setDone(x => Math.max(x, i));
  };
  const { field, select, multi } = wizardControls(blocking);
  const footer = (
    <>
      <button type="button" onClick={() => setStep(s => s - 1)} disabled={step === 0}>
        Back
      </button>
      <span className="dialog-footer-spacer" />
      <button type="button" onClick={onClose} disabled={busy && step === 7}>
        Cancel
      </button>
      {step < 7 ? (
        <button type="button" className="primary" onClick={() => go(step + 1)} disabled={blocking.length > 0 || (step === 6 && !preview)}>
          Next
        </button>
      ) : (
        <button type="button" className="primary" onClick={save} disabled={busy || !preview}>
          {busy ? 'Saving…' : 'Save to file'}
        </button>
      )}
    </>
  );
  return (
    <Modal title={existing ? `Add attributes to ${existing.label}` : 'New metric'} onCancel={onClose} className="item-editor kpi-wizard" footer={footer} footerNote={undefined}>
      <section className="wizard-body" aria-label={STEPS[step]}>
        <WizardStepper steps={STEPS} current={step} reachable={done} onGo={setStep} />
        <div className="wizard-step">
          {step === 0 && <MetricConceptStep draft={draft} bound={bound} existing={existing} concepts={concepts} set={set} field={field} />}
          {step === 1 && (
            <MetricDataStep existing={existing} draft={draft} model={model} models={models} dataSearch={dataSearch} setDataSearch={setDataSearch} set={set} field={field} select={select} />
          )}
          {step === 2 && (
            <MetricInputsStep existing={existing} draft={draft} model={model} fields={fields} expression={expression} metricOption={metricOption} set={set} field={field} select={select} />
          )}
          {step === 3 && <MetricTimeStep draft={draft} fields={fields} set={set} field={field} select={select} multi={multi} />}
          {step === 4 && <MetricTargetStep draft={draft} set={set} field={field} select={select} />}
          {step === 5 && <MetricGovernanceStep project={project} draft={draft} existing={existing} set={set} field={field} select={select} />}
          {step === 6 &&
            (busy && !preview ? (
              <p role="status">Explaining the {existing ? 'metric' : 'new metric'}…</p>
            ) : (
              preview && (
                <div className="wizard-preview">
                  <p>
                    <strong>{draft.label}</strong> = <code>{preview.explanation.formula}</code>
                  </p>
                  <h4>Built from</h4>
                  <CompositionTree className="wizard-tree" node={preview.explanation.tree} />
                  <h4>SQL preview</h4>
                  {'refused' in preview.explanation.sqlPreview ? (
                    <p className="item-note">{preview.explanation.sqlPreview.refused}</p>
                  ) : (
                    <pre aria-label="Preview · not executed">
                      <code>
                        <SqlCode sql={preview.explanation.sqlPreview.sql} />
                      </code>
                    </pre>
                  )}
                  <small>Preview, not executed.</small>
                </div>
              )
            ))}
          {step === 7 && preview && (
            <div className="wizard-preview">
              <p>Saving writes these changes in one step:</p>
              {preview.changes.map(change => (
                <div key={change.path}>
                  <h4>
                    {change.path}
                    {change.created ? ' (new file)' : ''}
                  </h4>
                  <pre aria-label={`Changes to ${change.path}`}>
                    {change.added.map(l => '+ ' + l).join('\n')}
                    {change.removed.length ? '\n' + change.removed.map(l => '- ' + l).join('\n') : ''}
                  </pre>
                </div>
              ))}
            </div>
          )}
          {error && (
            <p role="alert" className="dialog-error">
              {error}
            </p>
          )}
        </div>
      </section>
    </Modal>
  );
}
