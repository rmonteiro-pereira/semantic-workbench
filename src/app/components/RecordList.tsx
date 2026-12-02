import type { ReactNode } from 'react';
import './record-list.css';

/**
 * One column of a record list: its heading, which also labels the value on a phone card, and an
 * optional class for the value cell, such as a colour for a decision.
 */
export type RecordColumn<Entry> = { label: string; value: (record: Entry) => ReactNode; className?: (record: Entry) => string };

type RecordListProps<Entry> = {
  /** Names the list for screen readers, such as "Agent programs". */
  label: string;
  records: Entry[];
  columns: RecordColumn<Entry>[];
  /** A stable key for the record; the position helps when records can repeat, such as audit entries. */
  recordKey: (record: Entry, index: number) => string;
  /** Preserves a feature’s existing row selector. */
  rowClassName?: string;
  /** The buttons that act on one record; they sit in the last column. */
  actions?: (record: Entry) => ReactNode;
  /** A class for the list's frame, so a feature can size it to its page. */
  className?: string;
  /**
   * What decides when the records turn into labelled cards: the width of the list's own container (the default),
   * or the width of the window, for a page whose list spans it.
   */
  fitTo?: 'container' | 'window';
};

/**
 * A record's actions as plain named buttons side by side: open or edit first, a destructive action
 * last. Record lists put it in their last column; dense tables that keep their own rows use it too.
 */
export function RowActions({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className ? `row-actions ${className}` : 'row-actions'}>{children}</div>;
}

/** Lists records as a table on wide screens and labelled cards on a phone. */
export function RecordList<Entry>({ label, records, columns, recordKey, rowClassName, actions, className, fitTo = 'container' }: RecordListProps<Entry>) {
  const frame = ['record-list', fitTo === 'window' ? 'record-list-by-window' : '', className ?? ''].filter(Boolean).join(' ');
  return (
    <div className={frame}>
      <table className="record-list-records" aria-label={label}>
        <thead>
          <tr>
            {columns.map(column => (
              <th key={column.label}>{column.label}</th>
            ))}
            {actions && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {records.map((record, index) => (
            <tr key={recordKey(record, index)} className={rowClassName}>
              {columns.map(column => (
                <td key={column.label} data-label={column.label} className={column.className?.(record)}>
                  {column.value(record)}
                </td>
              ))}
              {actions && (
                <td data-label="Actions">
                  <RowActions>{actions(record)}</RowActions>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
