import React from 'react';
import { FieldControl } from '../projects/FieldControl';
import type { Draft } from './metric-draft';
import type { WizardProblem } from './metric-wizard-model';
/** What the wizard's dropdown helper needs: the chosen value, its change handler, the option list and the accessible label. */
export type SelectProps = { value: string; onChange: (value: string) => void; options: React.ReactNode; aria: string; empty?: string };

type WizardField = keyof Draft;

/** Creates the field, select and checkbox controls for the current step findings. */
export function wizardControls(blocking: WizardProblem[]) {
  const field = (key: WizardField, label: string, control: React.ReactNode, hint?: string, wide = false) => {
    const findings = blocking.filter(problem => problem.field === key);
    const errorId = `wizard-error-${label.replaceAll(' ', '-').toLowerCase()}`;
    return (
      <label className={wide ? 'wide' : ''}>
        <span>{label}</span>
        <FieldControl control={control} error={findings.map(problem => problem.message).join(' ')} errorId={errorId}>
          {hint && <small>{hint}</small>}
        </FieldControl>
      </label>
    );
  };
  const select = ({ value, onChange, options, aria, empty = '—' }: SelectProps) => (
    <select aria-label={aria} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {options}
    </select>
  );
  const toggledValues = (values: string[], option: string, checked: boolean) => (checked ? [...values, option] : values.filter(x => x !== option));
  const multi = (values: string[], options: string[], onChange: (selected: string[]) => void, aria: string) => (
    <div className="wizard-checks" role="group" aria-label={aria}>
      {options.map(option => (
        <label key={option} className="item-check">
          <input type="checkbox" checked={values.includes(option)} onChange={e => onChange(toggledValues(values, option, e.target.checked))} />
          {option}
        </label>
      ))}
    </div>
  );
  return { field, select, multi };
}
/** Controls shared by the wizard steps. */
export type WizardControls = ReturnType<typeof wizardControls>;
