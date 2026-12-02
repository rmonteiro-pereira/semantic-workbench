/** Displays an ODCS object's properties, relationships, lineage, Git history and declared quality
 * rules. */
import { useRecordedState } from '../workspace/hooks/useRecordedState';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { parse } from 'yaml';
import { ArrowLeft, ShieldCheck, Table2, Workflow } from 'lucide-react';
import { odcsForeignKeys } from '../../shared/odcs/foreign-keys';
import { scm, type Doc, type GitCommit as Commit } from '../projects/api';
import { diffObject, flattenProperties, lastChange, type ObjectDiff } from './odcs-diff';
import { buildLineage, closure, cardOfNode, type ForeignKeyHop, type LineageCard } from './lineage';
import { EmptyState } from '../projects/EmptyState';
import { LineageCanvas } from './LineageCanvas';
import { projectFiles, projectRevision } from './project-files';
import { rulesOf, tableTypeBadge } from './ContractOverview';
import { PropertiesTab } from './PropertiesTab';
import type { PropertyEditor } from './PropertyEditors';
import { ReadMore } from './ReadMore';
import { ScrollStrip } from '../components/ScrollStrip';
import { useFullscreen } from '../graph/fullscreen';
import './odcs.css';
import { Select } from '../components/SelectField';
// Quality rules are displayed as declared and never executed. Git history compares versions at
// property level.
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const text = (value: unknown) => {
  if (value === undefined || value === null) {
    return '';
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value);
};
type Version = Commit & { source: string; data: any };

type Tab = 'Lineage' | 'Relationships' | 'Data Quality' | 'Properties' | 'History';
const TABS: Tab[] = ['Lineage', 'Relationships', 'Data Quality', 'Properties', 'History'];
// The phone breakpoint of odcs.css, where the table's lineage stage keeps main's height and the panel scrolls.
const PHONE_LAYOUT = '(max-width: 760px)';

/**
 * Keeps a table's lineage stage wholly in view on a phone. The touch-size bars above the stage push it below the
 * fold and change height as the lineage changes state, so each time they do the panel scrolls just enough to show
 * the whole stage: the centre card and its direct neighbours show without a scroll. Full screen is left alone.
 */
function useStageInView(host: React.RefObject<HTMLDivElement | null>, tableKey: string) {
  useEffect(() => {
    const view = host.current?.querySelector('.lineage-view');
    if (!view || !matchMedia(PHONE_LAYOUT).matches) return;
    const observer = new ResizeObserver(() => {
      if (host.current?.matches(':fullscreen, .window-fill')) return;
      view.querySelector('.lineage-stage')?.scrollIntoView({ block: 'nearest' });
    });
    observer.observe(view);
    return () => observer.disconnect();
  }, [host, tableKey]);
}
type Props = {
  doc: Doc;
  data: any;
  objectName: string;
  projectDocs: Doc[];
  onBack: () => void;
  onOpenSource?: () => void;
  onOpenObject: (name: string) => void;
  onOpenInLineage?: (name: string) => void;
  onNeighborhood?: (card: LineageCard) => void;
  // Changes when Git reports a commit, switch or pull, so History follows commits made elsewhere.
  gitVersion?: number;
  // Opens properties in an edit dialog; without it the properties are read-only.
  editor?: PropertyEditor;
  // Says why cells are read-only, shown above the properties.
  propertiesNote?: string;
};
/** Displays one table's properties, lineage, relationships, history and quality. */
export function DatasetPage({ doc, data, objectName, projectDocs, onBack, onOpenSource, onOpenObject, onOpenInLineage, onNeighborhood, editor, propertiesNote, gitVersion = 0 }: Props) {
  const schema = list(data?.schema);
  const index = schema.findIndex((o: any) => o?.name === objectName);
  const object = schema[index];
  const [tab, setTab] = useRecordedState<Tab>('dataset.tab', 'Properties');
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [historyError, setHistoryError] = useState('');
  useEffect(() => {
    setTab('Properties');
  }, [objectName]);
  // The file's committed versions: last change in the header and the History tab.
  useEffect(() => {
    let live = true;
    setHistoryError('');
    scm
      .versions(doc.project, doc.path, 20)
      .then(vs => {
        if (!live) return;
        setVersions(
          vs.map(version => {
            let parsed: any = null;
            try {
              parsed = parse(version.source);
            } catch {}
            return { ...version, data: parsed };
          }),
        );
      })
      .catch(failure => {
        if (live) {
          setVersions([]);
          setHistoryError(failure.message);
        }
      });
    return () => {
      live = false;
    };
  }, [doc.project, doc.path, doc.hash, gitVersion]);
  if (!object)
    return (
      <section className="odcs-page" aria-label={`Table ${objectName}`}>
        <button className="odcs-back" onClick={onBack}>
          <ArrowLeft size={14} />
          All tables
        </button>
        <p className="odcs-note">{objectName} is no longer in this contract.</p>
      </section>
    );
  const properties = flattenProperties(object.properties);
  const rules = rulesOf(object);
  const changed = versions ? lastChange(versions, objectName) : null;
  const tags = list(object.tags);
  const backToTables = (
    <button className="odcs-back" onClick={onBack}>
      <ArrowLeft size={14} />
      All tables
    </button>
  );
  return (
    <section className={`odcs-page odcs-dataset${tab === 'Lineage' ? ' lineage-active' : ''}`} aria-label={`Table ${objectName}`}>
      {tab !== 'Lineage' && backToTables}
      {tab === 'Lineage' ? (
        <header className="odcs-head odcs-lineage-summary">
          {backToTables}
          <strong title={objectName}>{objectName}</strong>
          <button className="odcs-link" onClick={() => setTab('Properties')}>
            Properties
          </button>
        </header>
      ) : (
        <header className="odcs-head">
          <div className="odcs-title">
            <Table2 size={20} />
            <div>
              <h2>
                {objectName}
                {tableTypeBadge(object) && <span className="odcs-type-badge">{tableTypeBadge(object)}</span>}
              </h2>
              {object.physicalName && (
                <small>
                  <code>{text(object.physicalName)}</code>
                </small>
              )}
            </div>
            {onOpenInLineage && (
              <button type="button" className="odcs-head-action" aria-label={`Open ${objectName} in lineage`} onClick={() => onOpenInLineage(objectName)}>
                <Workflow size={14} />
                Open in lineage
              </button>
            )}
          </div>
          <div className="odcs-facts dataset-facts" role="group" aria-label="Table facts">
            <span>
              <b>Type</b>
              <span>{[object.physicalType, object.logicalType].filter(Boolean).map(text).join(' · ') || '—'}</span>
            </span>
            <span>
              <b>Properties</b>
              <span>
                {properties.length} {properties.length === 1 ? 'property' : 'properties'}
              </span>
            </span>
            <span>
              <b>Quality</b>
              <span>
                {rules.length} quality {rules.length === 1 ? 'rule' : 'rules'}
              </span>
            </span>
            <span>
              <b>Last change</b>
              <span>
                <LastChangeSummary loading={versions === null} change={changed} />
              </span>
            </span>
            {tags.length > 0 && (
              <span>
                <b>Tags</b>
                <span>
                  {tags.map(tag => (
                    <em key={text(tag)} className="odcs-tag">
                      {text(tag)}
                    </em>
                  ))}
                </span>
              </span>
            )}
          </div>
          {object.description && <ReadMore>{text(object.description)}</ReadMore>}
        </header>
      )}
      <ScrollStrip className="odcs-tabs" selection={tab} role="tablist" label="Asset views">
        {TABS.map(tabName => (
          <button key={tabName} role="tab" aria-selected={tab === tabName} className={tab === tabName ? 'selected' : ''} onClick={() => setTab(tabName)}>
            {tabName}
            {tabName === 'Data Quality' && rules.length > 0 && <small>{rules.length}</small>}
          </button>
        ))}
      </ScrollStrip>
      <div className="odcs-panel" role="tabpanel" aria-label={tab}>
        {tab === 'Properties' && propertiesNote && <p className="odcs-note">{propertiesNote}</p>}
        {tab === 'Properties' && <PropertiesTab data={data} objectIndex={index} onOpenObject={onOpenObject} editor={editor} />}
        {tab === 'Lineage' && <LineageTab doc={doc} projectDocs={projectDocs} objectName={objectName} onOpenObject={onOpenObject} onNeighborhood={onNeighborhood} />}
        {tab === 'Relationships' && <RelationshipsTab data={data} objectIndex={index} onOpenObject={onOpenObject} />}
        {tab === 'History' && <HistoryTab versions={versions} error={historyError} objectName={objectName} />}
        {tab === 'Data Quality' && <QualityTab object={object} onOpenSource={onOpenSource} />}
      </div>
    </section>
  );
}
// The asset's Lineage tab: the lineage canvas centred on this object, and per property the fields
// that read it and the metrics downstream of it, read from the same lineage graph.
/** The "Last change" line of the page header: the newest commit that touched the table. */
function LastChangeSummary({ loading, change }: { loading: boolean; change: Version | null }) {
  if (loading) return <>…</>;
  if (!change) return <>Not committed yet</>;
  return (
    <>
      {change.message} · <code>{change.commit.slice(0, 7)}</code> · {new Date(change.date).toLocaleDateString()} · {change.author}
    </>
  );
}

function LineageTab({
  doc,
  projectDocs,
  objectName,
  onOpenObject,
  onNeighborhood,
}: {
  doc: Doc;
  projectDocs: Doc[];
  objectName: string;
  onOpenObject: (name: string) => void;
  onNeighborhood?: (card: LineageCard) => void;
}) {
  const rev = projectRevision(projectDocs);
  const graph = useMemo(() => buildLineage(projectFiles(projectDocs), doc.path, rev), [rev, doc.path]);
  const id = [...graph.cards.values()].find(card => card.kind === 'object' && card.file === doc.path && card.label === objectName)?.id ?? '';
  const host = useRef<HTMLDivElement | null>(null);
  const fullscreen = useFullscreen(host);
  const card = graph.cards.get(id);
  useStageInView(host, `${id}:${!!card}`);
  const rows = useMemo(
    () =>
      (card?.columns ?? []).map(col => {
        const down = closure(graph, [col.id], 'down');
        const fields: string[] = [];
        const metrics: string[] = [];
        for (const node of down.nodes) {
          if (node === col.id) continue;
          const lineageCard = graph.cards.get(cardOfNode(graph, node));
          if (!lineageCard) continue;
          if (lineageCard.kind === 'dataset' && node !== lineageCard.id) fields.push(`${lineageCard.label}.${node.slice(lineageCard.id.length + 1)}`);
          if (lineageCard.kind === 'metric') metrics.push(lineageCard.label);
        }
        // A dataset that copies this table names its field after the column it copies.
        for (const copy of card?.copies ?? []) if (copy.columns.includes(col.path)) fields.push(`${copy.dataset}.${col.path}`);
        return {
          path: col.path,
          fields: [...new Set(fields)].sort(),
          metrics: [...new Set(metrics)].sort(),
        };
      }),
    [graph, card],
  );
  if (!card) return <p className="odcs-note">No lineage for this table.</p>;
  return (
    <>
      <div ref={host} className={`odcs-lineage-host${fullscreen.fallback ? ' window-fill' : ''}`}>
        <LineageCanvas
          key={id}
          graph={graph}
          center={id}
          compact
          ariaLabel="Lineage graph"
          historyKey={`lineage.detail:${doc.id}:${id}`}
          pierceFromCenter
          fullscreen={fullscreen}
          onOpenAsset={c => onOpenObject(c.label)}
          onNeighborhood={onNeighborhood}
        />
      </div>
      <h3 className="odcs-subhead">Property lineage</h3>
      <div className="odcs-table-wrap">
        <table className="odcs-table compact stack" aria-label="Property lineage">
          <thead>
            <tr>
              <th>Property</th>
              <th>Read by fields</th>
              <th>Metrics downstream</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.path}>
                <td data-label="Property">
                  <code>{row.path}</code>
                </td>
                <td data-label="Read by fields">
                  {row.fields.length ? (
                    row.fields.map(field => (
                      <code key={field} className="odcs-chip">
                        {field}
                      </code>
                    ))
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
                <td data-label="Metrics downstream">
                  {row.metrics.length ? (
                    row.metrics.map(metric => (
                      <span key={metric} className="odcs-chip metric">
                        {metric}
                      </span>
                    ))
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
// Relationships: foreign keys out of and into each column, both directions, with links.
function RelationshipsTab({ data, objectIndex, onOpenObject }: { data: any; objectIndex: number; onOpenObject: (name: string) => void }) {
  const schema = list(data?.schema);
  const name = String(schema[objectIndex]?.name);
  const rows = useMemo(() => {
    const out: {
      column: string;
      direction: 'out' | 'in';
      other: string;
      hop: ForeignKeyHop;
    }[] = [];
    for (const odcsForeignKey of odcsForeignKeys(data))
      odcsForeignKey.fromColumns.forEach((fromColumn, i) => {
        if (odcsForeignKey.from === objectIndex)
          out.push({
            column: fromColumn,
            direction: 'out',
            other: String(schema[odcsForeignKey.to]?.name),
            hop: {
              child: `${name}.${fromColumn}`,
              parent: `${String(schema[odcsForeignKey.to]?.name)}.${odcsForeignKey.toColumns[i]}`,
            },
          });
        if (odcsForeignKey.to === objectIndex)
          out.push({
            column: odcsForeignKey.toColumns[i],
            direction: 'in',
            other: String(schema[odcsForeignKey.from]?.name),
            hop: {
              child: `${String(schema[odcsForeignKey.from]?.name)}.${fromColumn}`,
              parent: `${name}.${odcsForeignKey.toColumns[i]}`,
            },
          });
      });
    return out.sort((a, b) => a.column.localeCompare(b.column) || a.direction.localeCompare(b.direction) || a.other.localeCompare(b.other));
  }, [data, objectIndex]);
  if (!rows.length) return <p className="odcs-note">{name} has no foreign keys and no other table references it.</p>;
  return (
    <>
      <DirectionLegend tableName={name} />
      <div className="odcs-table-wrap odcs-relationships">
        <table className="odcs-table compact stack" aria-label="Relationships">
          <thead>
            <tr>
              <th>Foreign key</th>
              <th>Direction</th>
              <th>Other table</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <td data-label="Foreign key">
                  <code>{row.hop.child}</code> references <code>{row.hop.parent}</code>
                </td>
                <td data-label="Direction">{row.direction === 'out' ? <span className="odcs-dir out">references</span> : <span className="odcs-dir in">referenced by</span>}</td>
                <td data-label="Other table">
                  <button type="button" className="odcs-link fk" aria-label={`Open ${row.other}`} onClick={() => onOpenObject(row.other)}>
                    {row.other}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
// One legend for the two direction chips, so a colour is never the only clue to its meaning.
function DirectionLegend({ tableName }: { tableName: string }) {
  return (
    <dl className="odcs-legend" aria-label="Direction legend">
      <div>
        <dt>
          <span className="odcs-dir out">references</span>
        </dt>
        <dd>{tableName} holds the key and points at the other table.</dd>
      </div>
      <div>
        <dt>
          <span className="odcs-dir in">referenced by</span>
        </dt>
        <dd>The other table holds the key and points at {tableName}.</dd>
      </div>
    </dl>
  );
}
function HistoryTab({ versions, error, objectName }: { versions: Version[] | null; error: string; objectName: string }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  useEffect(() => {
    if (versions && versions.length > 1) {
      setFrom(versions[1].commit);
      setTo(versions[0].commit);
    }
  }, [versions]);
  if (error)
    return (
      <p role="alert" className="odcs-note">
        History is not available: {error}
      </p>
    );
  if (!versions) return <p className="odcs-note">Loading versions…</p>;
  const count = (v: Version) => {
    const o = list(v.data?.schema).find((x: any) => x?.name === objectName);
    return o ? flattenProperties(o.properties).length : null;
  };
  const fromVersion = versions.find(v => v.commit === from);
  const toVersion = versions.find(v => v.commit === to);
  const diff: ObjectDiff | null = fromVersion && toVersion ? diffObject(fromVersion.data, toVersion.data, objectName) : null;
  const option = (version: Version) => (
    <option key={version.commit} value={version.commit}>
      {version.commit.slice(0, 7)} · {text(version.data?.version)} · {version.message}
    </option>
  );
  return (
    <>
      <div className="odcs-table-wrap">
        <table className="odcs-table compact stack" aria-label="Versions">
          <thead>
            <tr>
              <th>Version</th>
              <th>Date</th>
              <th>Author</th>
              <th>Message</th>
              <th className="num">Properties</th>
            </tr>
          </thead>
          <tbody>
            {versions.map(version => (
              <tr key={version.commit} className={version.commit === from || version.commit === to ? 'selected' : ''}>
                <td data-label="Version">
                  {text(version.data?.version) || '—'} <code>{version.commit.slice(0, 7)}</code>
                </td>
                <td data-label="Date">{new Date(version.date).toLocaleString()}</td>
                <td data-label="Author">{version.author}</td>
                <td data-label="Message">{version.message}</td>
                <td className="num" data-label="Properties">
                  {count(version) ?? <span className="muted">absent</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {versions.length < 2 ? (
        <p className="odcs-note">{versions.length ? 'Only one committed version so far; commit a change to compare versions.' : 'This file has no commits yet.'}</p>
      ) : (
        <>
          <div className="odcs-compare">
            <label>
              <span>From version</span>
              <Select aria-label="From version" value={from} onChange={e => setFrom(e.target.value)}>
                {versions.map(option)}
              </Select>
            </label>
            <label>
              <span>To version</span>
              <Select aria-label="To version" value={to} onChange={e => setTo(e.target.value)}>
                {versions.map(option)}
              </Select>
            </label>
          </div>
          <section className="odcs-changes" aria-label="Changes between versions">
            {!diff ? (
              <p className="odcs-note">No changes to {objectName} between these versions.</p>
            ) : (
              <>
                {diff.kind !== 'changed' && (
                  <p>
                    <span className={`odcs-change ${diff.kind}`}>{diff.kind}</span> {objectName} {diff.kind === 'added' ? 'appears' : 'disappears'} in this version.
                  </p>
                )}
                {diff.attributes.length > 0 && (
                  <ul className="odcs-change-list">
                    {diff.attributes.map(change => (
                      <li key={change.attribute}>
                        <span className="odcs-change changed">changed</span>
                        <b>{change.attribute}</b> <Values before={change.before} after={change.after} />
                      </li>
                    ))}
                  </ul>
                )}
                <ul className="odcs-change-list">
                  {diff.properties.map(property => (
                    <li key={property.kind + property.path}>
                      <span className={`odcs-change ${property.kind}`}>{property.kind}</span>
                      <code>{property.path}</code>
                      {property.changes.length > 0 && (
                        <ul>
                          {property.changes.map(change => (
                            <li key={change.attribute}>
                              <b>{change.attribute}</b> <Values before={change.before} after={change.after} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </>
      )}
    </>
  );
}
const shown = (value: unknown) => {
  if (value === undefined) {
    return '(none)';
  }
  if (typeof value === 'string') {
    return value;
  }
  return JSON.stringify(value);
};
const Values = ({ before, after }: { before: unknown; after: unknown }) => (
  <span className="odcs-values">
    <del>{shown(before)}</del> → <ins>{shown(after)}</ins>
  </span>
);
const OPERATORS: [string, string][] = [
  ['mustBe', '='],
  ['mustNotBe', '≠'],
  ['mustBeGreaterThan', '>'],
  ['mustBeGreaterOrEqualTo', '≥'],
  ['mustBeLessThan', '<'],
  ['mustBeLessOrEqualTo', '≤'],
];
/** Formats a declared quality rule's threshold for display. */
export function threshold(rule: any) {
  for (const [operatorKey, op] of OPERATORS) if (rule?.[operatorKey] !== undefined) return `${op} ${text(rule[operatorKey])}`;
  if (Array.isArray(rule?.mustBeBetween)) return `between ${text(rule.mustBeBetween[0])} and ${text(rule.mustBeBetween[1])}`;
  if (Array.isArray(rule?.mustNotBeBetween)) return `not between ${text(rule.mustNotBeBetween[0])} and ${text(rule.mustNotBeBetween[1])}`;
  return '';
}
type QualityRow = { scope: string; rule: any };
type QualityColumn = { label: string; cell: (row: QualityRow) => React.ReactNode; filled: boolean };

/** Lists the quality table's columns; a column no rule fills is left out. */
function qualityColumns(rows: QualityRow[]): QualityColumn[] {
  const filled = (read: (rule: any) => unknown) => rows.some(row => Boolean(read(row.rule)));
  const columns: QualityColumn[] = [
    {
      label: 'Applies to',
      filled: true,
      cell: ({ scope }) => (scope === 'Table' ? <span className="muted">Table</span> : <code>{scope}</code>),
    },
    { label: 'Rule', filled: filled(r => r.name), cell: ({ rule }) => text(rule.name) },
    {
      label: 'Dimension',
      filled: filled(r => r.dimension),
      cell: ({ rule }) => text(rule.dimension),
    },
    {
      label: 'Severity',
      filled: filled(r => r.severity),
      cell: ({ rule }) => (rule.severity ? <span className={`odcs-severity s-${text(rule.severity)}`}>{text(rule.severity)}</span> : null),
    },
    { label: 'Type', filled: filled(r => r.type), cell: ({ rule }) => text(rule.type) },
    {
      label: 'Check',
      filled: filled(r => r.metric ?? r.rule ?? r.query),
      cell: ({ rule }) => (
        <>
          {text(rule.metric ?? rule.rule)}
          {rule.query && <code className="odcs-query">{text(rule.query)}</code>}
        </>
      ),
    },
    { label: 'Threshold', filled: filled(threshold), cell: ({ rule }) => threshold(rule) },
    { label: 'Unit', filled: filled(r => r.unit), cell: ({ rule }) => text(rule.unit) },
    {
      label: 'Description',
      filled: filled(r => r.description),
      cell: ({ rule }) => text(rule.description),
    },
  ];
  return columns.filter(column => column.filled);
}

function QualityTab({ object, onOpenSource }: { object: any; onOpenSource?: () => void }) {
  const rules: QualityRow[] = [
    ...list(object.quality).map(r => ({ scope: 'Table', rule: r })),
    ...flattenProperties(object.properties).flatMap(p => list(p.property.quality).map(r => ({ scope: p.path, rule: r }))),
  ];
  const columns = qualityColumns(rules);
  return (
    <>
      {!rules.length ? (
        <EmptyState icon={<ShieldCheck size={28} />} title="No quality rules declared" action={onOpenSource && <button onClick={onOpenSource}>Open Source tab</button>}>
          Add a quality list to this table or to one of its properties in the contract file (Source tab). Rules appear here as declared; the workbench does not run them.
        </EmptyState>
      ) : (
        <>
          <p className="odcs-note">Rules are shown as declared in the contract; the workbench does not run them.</p>
          <div className="odcs-table-wrap">
            <table className="odcs-table stack" aria-label="Quality rules">
              <thead>
                <tr>
                  {columns.map(column => (
                    <th key={column.label}>{column.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rules.map((row, i) => (
                  <tr key={i}>
                    {columns.map(column => (
                      <td key={column.label} data-label={column.label}>
                        {column.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
