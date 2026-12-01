/** Edits one item's fields or source as a draft, then validates and saves against its base hash. */
import { declaredRenames } from '../../shared/edit/address-changes';
import { useCapabilities } from '../auth/Capabilities';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, FileCode, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Issue } from '../../shared/validation/diagnostics';
import { Modal } from '../projects/Modal';
import { FieldControl } from '../projects/FieldControl';
import { api, StaleSave, type Doc } from '../projects/api';
import { CodeEditor } from '../editor/CodeEditor';
import { diffPatches } from '../../shared/editor/patch';
import { validateInWorker } from '../editor/lint';
import { itemValue } from '../../shared/edit/yaml-patch';
import { openFragment, splice, fragmentValue, fragmentIssues, setField } from './fragment';
import { allowedStatuses, childLists, extensionOf, fieldsFor, itemName, nameKey, kindLabel, readField, type Choices, type FieldSpec, type ItemKind, type Path } from '../../shared/edit/item-model';
import { findReferences, rewriteReferences, unrewritableReferences, type Reference } from './references';
import './edit.css';
import { SqlField } from '../editor/SqlField';
import { Select } from '../components/SelectField';
// Item editor: the selected entity, relationship or metric only, as a form of its attributes or as
// its own source lines, with the shared validation shown inline. The change is a draft in this
// dialog until Save, which writes it in place (base-hash checked).
/** Reports the saved document version and the item selected after editing. */
export type Saved = { docId: string; source: string; hash: string };
type Props = {
  doc: Doc;
  base: string;
  path: Path;
  kind: ItemKind;
  projectDocs: Doc[];
  choices: Choices;
  onClose: () => void;
  onSaved: (saved: Saved[]) => void;
  onOpenItem: (path: Path, kind: ItemKind) => void;
  onAddChild: (kind: ItemKind, owner: Path) => void;
  onDelete: () => void;
  onOpenSource: (line: number) => void;
};
const display = (spec: FieldSpec, value: any) => {
  if (spec.input === 'list') {
    if (Array.isArray(value)) {
      return value.join(', ');
    }
    return value ?? '';
  }
  if (value === undefined || value === null) {
    return '';
  }
  return String(value);
};
/** One reference a rename cannot rewrite, as the refusal message names it. */
function unqualifiedReference(blocker: { file: string; line: number; excerpt: string }, oldName: string) {
  return `${blocker.file}:${blocker.line} names "${oldName}" without saying which concept defines it (${blocker.excerpt})`;
}

/** Edits an item's fields or source and validates the draft before saving. */
export function ItemEditor({ doc, base, path, kind, projectDocs, choices, onClose, onSaved, onOpenItem, onAddChild, onDelete, onOpenSource }: Props) {
  const access = useCapabilities(doc.project);
  const fragment = useMemo(() => openFragment(base, path), []);
  const [text, setText] = useState(fragment.text);
  const [tab, setTab] = useState<'fields' | 'source'>('fields');
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [reopened, setReopened] = useState(false);
  const [check, setCheck] = useState<{ text: string; issues: Issue[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<Set<number>>(new Set());
  const [dependents, setDependents] = useState<Reference[] | null>(null);
  const original = useMemo(() => fragmentValue(fragment, fragment.text).value, []);
  const parsed = useMemo(() => fragmentValue(fragment, text), [text]);
  const draft = useMemo(() => splice(base, fragment, text), [text]);
  const oldName = itemName(kind, original);
  const newName = parsed.value ? itemName(kind, parsed.value) : oldName;
  const ownerName = useMemo(() => (kind === 'field' || kind === 'odcs-property' ? String(itemValue(base, path.slice(0, -2))?.name ?? '') : undefined), []);
  // A metric's dependents are listed before any change is saved; found after the first paint.
  useEffect(() => {
    if (kind !== 'metric') return;
    const timer = setTimeout(() => setDependents(findReferences({ kind, name: oldName, docId: doc.id, path }, projectDocs).filter(r => r.dependent)), 30);
    return () => clearTimeout(timer);
  }, []);
  // A rename: what still names the old name (rewritten only where ticked).
  const renamed = !!oldName && !!newName && newName !== oldName;
  const references = useMemo(
    () =>
      renamed
        ? findReferences(
            { kind, name: oldName, docId: doc.id, path, owner: ownerName },
            projectDocs.map(d => (d.id === doc.id ? { ...d, source: base } : d)),
          )
        : [],
    [renamed],
  );
  // A renamed relationship rewrites every reference unless the person unticks it, because a half-renamed relationship breaks the ontology.
  useEffect(() => setConfirmed(kind === 'ontology-relationship' ? new Set(references.map((_, index) => index)) : new Set()), [renamed]);
  const blockers = useMemo(
    () =>
      renamed
        ? unrewritableReferences(
            { kind, name: oldName, docId: doc.id, path },
            projectDocs.map(d => (d.id === doc.id ? { ...d, source: base } : d)),
          )
        : [],
    [renamed],
  );
  // Ticked rewrites in this file are part of the draft that is checked and saved.
  const effective = useMemo(() => {
    const own = references.filter((r, i) => confirmed.has(i) && r.docId === doc.id);
    if (!own.length) return draft;
    const shift = draft.length - base.length;
    return rewriteReferences(
      [{ id: doc.id, path: doc.path, filename: doc.filename, source: draft }],
      own.map(r => (r.from >= fragment.to ? { ...r, from: r.from + shift, to: r.to + shift } : r)),
      newName,
    )[0].source;
  }, [draft, references, confirmed, newName]);
  const pending = check?.text !== effective;
  const issues = check?.issues ?? [];
  const errors = issues.filter(i => i.severity === 'error');
  const changed = effective !== base;
  // The whole draft is checked in the worker after a short pause; Save waits for the result.
  useEffect(() => {
    const timer = setTimeout(() => {
      const at = effective;
      validateInWorker(at, doc.filename)
        .then(issues => setCheck({ text: at, issues }))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [effective]);

  const canSave = changed && !pending && !errors.length && !parsed.error && !saving && !blockers.length;
  const fields = fieldsFor(kind, choices);
  const extension = extensionOf(parsed.value)?.value;
  const status = extensionOf(original)?.value?.status;
  function edit(spec: FieldSpec, input: string | boolean) {
    if (typeof input === 'string') setTexts(t => ({ ...t, [spec.key]: input }));
    const updated = setField(text, fragment, { filename: doc.filename, kind, spec, input, original });
    setText(updated.text);
    if (kind === 'metric') setReopened(updated.reopened);
  }
  async function save() {
    setSaving(true);
    setError('');
    try {
      const chosen = references.filter((_, i) => confirmed.has(i));
      const main = effective;
      const others = rewriteReferences(
        projectDocs,
        chosen.filter(r => r.docId !== doc.id),
        newName,
      );
      const savedName = itemName(kind, itemValue(doc.source, path));
      const selectedPath = renamed && savedName === oldName ? path : undefined;
      const declaredMigrations = declaredRenames(doc.source, main, { project: doc.project, document: doc.path.split('/') }, selectedPath);
      const written: Saved[] = [];
      if (!others.length) {
        const saved = await api.save(doc.project, doc.path, doc.hash, main, { patches: diffPatches(doc.source, main), declaredMigrations });
        written.push({ docId: doc.id, source: saved.source ?? main, hash: saved.hash });
      } else {
        const files = [{ doc, source: main }, ...others.map(o => ({ doc: projectDocs.find(d => d.id === o.docId)!, source: o.source }))];
        const batchSaved = await api.saveBatch(
          doc.project,
          files.map(file => ({
            path: file.doc.path,
            baseHash: file.doc.hash,
            patches: diffPatches(file.doc.source, file.source),
          })),
          { declaredMigrations },
        );
        files.forEach((file, i) =>
          written.push({
            docId: file.doc.id,
            source: batchSaved.written[i].source ?? file.source,
            hash: batchSaved.written[i].hash,
          }),
        );
      }
      onSaved(written);
    } catch (error) {
      setError(error instanceof StaleSave ? 'Not saved: the file changed since this editor opened. Close it and open the item again.' : (error as Error).message);
      setSaving(false);
    }
  }
  const shown = (spec: FieldSpec) => !spec.when || spec.when(spec.extension ? extension : parsed.value);
  const children = (childLists[kind] ?? []).map(c => ({
    ...c,
    items: Array.isArray(parsed.value?.[c.key]) ? (parsed.value[c.key] as any[]) : [],
  }));
  const label = kind === 'metric' ? extensionOf(original)?.value?.label : undefined;
  const title = `Edit ${label || oldName || kindLabel[kind]}`;
  const firstField = useRef<HTMLElement | null>(null);
  useEffect(() => {
    firstField.current?.focus();
  }, []);
  let editStatus;
  if (pending && changed) {
    editStatus = 'Checking…';
  } else if (parsed.error) {
    editStatus = 'Not one item';
  } else if (errors.length) {
    editStatus = `${errors.length} finding${errors.length === 1 ? '' : 's'} to fix`;
  } else if (changed) {
    editStatus = 'Unsaved changes';
  } else {
    editStatus = 'No changes';
  }
  const footer = (
    <>
      <button type="button" className="item-delete destructive" hidden={!access.can('edit')} onClick={onDelete} disabled={saving}>
        <Trash2 size={13} />
        Delete…
      </button>
      <span className="item-state" role="status">
        {editStatus}
      </span>
      <button type="button" onClick={onClose} disabled={saving}>
        Cancel
      </button>
      <button type="button" className="primary" onClick={save} title={access.control('edit').title} disabled={!canSave || !access.can('edit')}>
        {saving ? 'Saving…' : 'Save to file'}
      </button>
    </>
  );
  let tabBody;
  if (tab === 'fields') {
    if (parsed.error) {
      tabBody = (
        <p role="alert" className="dialog-error">
          {parsed.error}
        </p>
      );
    } else {
      tabBody = (
        <div className="item-fields">
          {fields.filter(shown).map((spec, fieldIndex) => {
            const value = readField(parsed.value, spec);
            const id = `item-field-${spec.key}`;
            const ref = (el: HTMLElement | null) => {
              if (fieldIndex === 0) firstField.current = el;
            };
            const fieldPath = '/' + [...path, ...spec.at].join('/');
            const fieldIssues = errors.filter(issue => issue.path === fieldPath || (spec.key === nameKey(kind) && issue.code === 'duplicate'));
            const common = {
              id,
              'aria-labelledby': id + '-label',
              'aria-describedby': spec.hint ? id + '-hint' : undefined,
            };
            let input: React.ReactNode;
            if (spec.input === 'boolean') input = <input ref={ref as any} {...common} type="checkbox" checked={!!value} onChange={e => edit(spec, e.target.checked)} />;
            else if (spec.input === 'select') {
              const options = spec.key === 'ext.status' ? allowedStatuses(status) : (spec.options ?? []);
              const current = display(spec, value);
              input = (
                <Select ref={ref as any} {...common} value={current} onChange={e => edit(spec, e.target.value)}>
                  {!options.includes(current) && <option value={current}>{current || '—'}</option>}
                  {options.map(option => (
                    <option key={option} value={option}>
                      {option || '—'}
                    </option>
                  ))}
                </Select>
              );
            } else if (spec.input === 'code')
              input = <SqlField id={id} labelledBy={id + '-label'} dialect="ANSI_SQL" rows={3} value={texts[spec.key] ?? display(spec, value)} onChange={v => edit(spec, v)} />;
            else if (spec.input === 'textarea')
              input = <textarea ref={ref as any} {...common} rows={2} value={texts[spec.key] ?? display(spec, value)} onChange={e => edit(spec, e.target.value)} spellCheck />;
            else
              input = (
                <input
                  ref={ref as any}
                  {...common}
                  list={spec.options?.length ? id + '-options' : undefined}
                  title={texts[spec.key] ?? display(spec, value)}
                  value={texts[spec.key] ?? display(spec, value)}
                  onChange={e => edit(spec, e.target.value)}
                />
              );
            return (
              <label key={spec.key} className={spec.input === 'boolean' ? 'item-check' : ''} htmlFor={id}>
                <span id={id + '-label'}>
                  {spec.label}
                  {spec.required && <em aria-hidden> *</em>}
                </span>
                <FieldControl control={input} error={fieldIssues.map(issue => issue.message).join(' ')}>
                  {spec.input !== 'select' && spec.options?.length ? (
                    <datalist id={id + '-options'}>
                      {spec.options.map(o => (
                        <option key={o} value={o} />
                      ))}
                    </datalist>
                  ) : null}
                  {spec.hint && <small id={id + '-hint'}>{spec.hint}</small>}
                </FieldControl>
              </label>
            );
          })}
        </div>
      );
    }
  } else {
    tabBody = (
      <div className="item-source">
        <CodeEditor
          ariaLabel={`Source of ${oldName || kindLabel[kind]}`}
          filename={doc.filename}
          value={text}
          onChange={setText}
          validate={async editedText => fragmentIssues(await validateInWorker(splice(base, fragment, editedText), doc.filename), fragment, editedText)}
        />
      </div>
    );
  }
  return (
    <Modal title={title} onCancel={onClose} className="item-editor" footer={footer}>
      <p className="item-editor-where">
        <span className="item-kind">{kindLabel[kind]}</span>
        <span>
          {doc.path} · line {fragment.line}
        </span>
        <button type="button" className="link" onClick={() => onOpenSource(fragment.line)}>
          <FileCode size={13} />
          Open in Source
        </button>
      </p>
      {kind === 'metric' && reopened && (
        <p role="status" className="item-note">
          <AlertTriangle size={13} />
          This metric was approved. Changing its definition returns it to proposed for review.
        </p>
      )}
      {kind === 'metric' && dependents && dependents.length > 0 && (
        <p className="item-dependents">
          <strong>Used by</strong> {[...new Set(dependents.map(d => `${d.dependent!.label} (${d.file})`))].join(' · ')}. Saving changes what these show.
        </p>
      )}
      {issues.length > 0 && (
        <ul className="item-findings" aria-label="Findings">
          {fragmentIssues(issues, fragment, text).map((issue, index) => (
            <li key={index} className={issue.severity}>
              <AlertTriangle size={12} />
              {issue.line ? `Line ${issue.line}: ` : ''}
              {issue.message}
            </li>
          ))}
        </ul>
      )}
      <div className="item-tabs" role="tablist" aria-label="Edit as">
        <button
          role="tab"
          aria-selected={tab === 'fields'}
          className={tab === 'fields' ? 'selected' : ''}
          onClick={() => {
            setTab('fields');
            setTexts({});
          }}
          disabled={!!parsed.error}
        >
          Fields
        </button>
        <button role="tab" aria-selected={tab === 'source'} className={tab === 'source' ? 'selected' : ''} onClick={() => setTab('source')}>
          Source
        </button>
      </div>
      {tabBody}
      {children.map(child => (
        <section key={child.key} className="item-children" aria-label={child.label}>
          <h3>
            {child.label} <span>{child.items.length}</span>
            <button type="button" onClick={() => onAddChild(child.kind, path)} disabled={changed} title={changed ? 'Save or cancel this edit first' : undefined}>
              <Plus size={12} />
              Add
            </button>
          </h3>
          {child.items.length > 0 && (
            <ul>
              {child.items.map((item, i) => (
                <li key={i}>
                  <span>{itemName(child.kind, item) || `#${i + 1}`}</span>
                  <button
                    type="button"
                    onClick={() => onOpenItem([...path, child.key, i], child.kind)}
                    disabled={changed}
                    aria-label={`Edit ${itemName(child.kind, item) || child.label + ' ' + (i + 1)}`}
                  >
                    <Pencil size={12} />
                    Edit
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {blockers.length > 0 && (
        <p role="alert" className="dialog-error">
          {`This rename cannot be saved: ${blockers.map(blocker => unqualifiedReference(blocker, oldName)).join('; ')}. Qualify that reference with its concept first.`}
        </p>
      )}
      {renamed && (
        <section className="item-references" aria-label="References to the old name">
          <strong>{references.length ? `${references.length} reference${references.length === 1 ? '' : 's'} still name "${oldName}"` : `Nothing else in the project names "${oldName}".`}</strong>
          {references.length > 0 && (
            <>
              <p>Tick the ones to rewrite to "{newName}". Unticked references keep the old name.</p>
              <ul>
                {references.map((reference, i) => (
                  <li key={i}>
                    <label className="item-check">
                      <input
                        type="checkbox"
                        checked={confirmed.has(i)}
                        onChange={event =>
                          setConfirmed(members => {
                            const next = new Set(members);
                            if (event.target.checked) next.add(i);
                            else next.delete(i);
                            return next;
                          })
                        }
                      />
                      <span>
                        <code>
                          {reference.file}:{reference.line}
                        </code>{' '}
                        {reference.where}
                        <small>{reference.excerpt}</small>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {error && (
        <p role="alert" className="dialog-error">
          {error}
        </p>
      )}
    </Modal>
  );
}
