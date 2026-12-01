import type { ProposalSummary } from '../../shared/proposals/proposal';
import { RecordList, RowActions, type RecordColumn } from '../components/RecordList';
import { STATUS_LABEL } from './proposal-wording';

const proposalDetails: RecordColumn<ProposalSummary>[] = [
  { label: 'Status', value: item => <span className={`proposal-status status-${item.status}`}>{STATUS_LABEL[item.status]}</span> },
  { label: 'Projects', value: item => item.projects.map(project => project.name).join(', ') },
  { label: 'Contributors', value: item => (item.contributors.length ? item.contributors.join(', ') : 'No contributions yet') },
  { label: 'Last moved', value: item => new Date(item.lastMovementAt).toLocaleString() },
];

/** Lists proposals with their names as buttons that open them. */
export function ProposalList({ items, onOpen }: { items: ProposalSummary[]; onOpen: (id: string) => void }) {
  const columns: RecordColumn<ProposalSummary>[] = [
    {
      label: 'Proposal',
      value: item => (
        <RowActions>
          <button type="button" className="proposal-row" onClick={() => onOpen(item.id)}>
            <strong className="proposal-name">{item.name}</strong>
          </button>
        </RowActions>
      ),
    },
    ...proposalDetails,
  ];
  return <RecordList label="Proposals" className="proposal-list" records={items} columns={columns} recordKey={item => item.id} />;
}
