import { useMemo } from 'react';
import { cardRows, type LineageGraph, type LineageCard, type ColumnWhy } from './lineage';
import type { useLineageReach } from './useLineageReach';
import type { useLayout } from './useLineageLayout';
import type { CardData } from './LineageCard';
import { CARD_W, cardGeometry } from './lineage-layout';
import type { useMeasuredNodeSizes } from './useLineageLayout';
import type { ExpansionSet } from '../graph/expansion';

type Reach = ReturnType<typeof useLineageReach>;
type Path = { nodes: Set<string>; edges: Set<number> } | null;
type Rows = Map<string, ReturnType<typeof cardRows>>;
type Result = ReturnType<typeof useLayout>['result'];

const MAPPING_KINDS = { concept: 'Concept', dataset: 'Dataset', metric: 'Metric' };
/** Builds rendered cards and their interaction callbacks without changing their layout. */
export function useLineageNodes({
  graph,
  result,
  reach,
  rowsByCard,
  openColumns,
  why,
  listRows,
  selected,
  path,
  center,
  select,
  walkTo,
  onOpenAsset,
  groupOf,
  mapping,
  onFinding,
  sets,
  cardHeights,
  overview,
  sizeFor,
  keepOnScreen,
  setOpenColumns,
  setOpenGroups,
  expand,
  collapse,
}: {
  graph: LineageGraph;
  result: Result;
  reach: Reach;
  rowsByCard: Rows;
  openColumns: Set<string>;
  why: ColumnWhy;
  listRows: number;
  selected: string;
  path: Path;
  center: string;
  select: (id: string) => void;
  walkTo: (id: string, selected?: string) => void;
  onOpenAsset?: (card: LineageCard) => void;
  groupOf?: (card: LineageCard) => { name: string; color: string } | undefined;
  mapping: boolean;
  onFinding?: (card: LineageCard, message: string) => void;
  sets: ExpansionSet[];
  cardHeights: Map<string, number>;
  overview: boolean;
  sizeFor: ReturnType<typeof useMeasuredNodeSizes>['sizeFor'];
  keepOnScreen: (id: string) => void;
  setOpenColumns: React.Dispatch<React.SetStateAction<Set<string>>>;
  setOpenGroups: React.Dispatch<React.SetStateAction<Set<string>>>;
  expand: (id: string) => void;
  collapse: (id: string) => void;
}) {
  const cardFor = (id: string) => graph.cards.get(id) ?? reach.groups.get(id)!;
  const nodes = useMemo(() => {
    if (!result) return [];
    return [...reach.cards]
      .filter(id => result.layout.positions[id])
      .map(id => {
        const lineageCard = cardFor(id);
        const cardRowSet = rowsByCard.get(id)!;
        const group = groupOf?.(lineageCard);
        const isGroup = reach.groups.has(id);
        const data: CardData = {
          kindNames: mapping ? MAPPING_KINDS : undefined,
          onFinding,
          card: lineageCard,
          overview,
          rows: cardRowSet.rows,
          more: cardRowSet.hidden,
          columnsOpen: openColumns.has(id),
          filterable: cardRowSet.filterable,
          listRows,
          connected: why.connected,
          hiddenNeighbours: isGroup ? 1 : (reach.hidden.get(id) ?? 0),
          group: isGroup,
          selected,
          onPath: path?.nodes ?? null,
          center: id === center,
          tint: group?.color,
          expanded: reach.expandedBy.has(id),
          onSelect: select,
          onOpenColumns: cid => {
            keepOnScreen(cid);
            setOpenColumns(x => new Set([...x, cid]));
          },
          onCloseColumns: cid => {
            keepOnScreen(cid);
            setOpenColumns(x => new Set([...x].filter(other => other !== cid)));
          },
          onWalk: cid => walkTo(cid, selected || undefined),
          onExpand: cid => (reach.groups.has(cid) ? setOpenGroups(s => new Set([...s, cid])) : expand(cid)),
          onCollapse: collapse,
          onOpenAsset,
        };
        return {
          id,
          type: 'card',
          position: result.layout.positions[id],
          initialWidth: CARD_W,
          initialHeight: cardHeights.get(id),
          measured: sizeFor(
            id,
            JSON.stringify([
              cardRowSet.rows.map(row => row.id),
              cardGeometry(lineageCard, cardRowSet.rows),
              cardRowSet.hidden,
              data.columnsOpen,
              overview,
              data.columnsOpen ? listRows : 0,
              data.columnsOpen ? lineageCard.columns.filter(row => why.connected.has(row.id)).map(row => row.id) : [],
            ]),
          ),
          data: data as unknown as Record<string, unknown>,
          draggable: false,
          selectable: false,
          style: { pointerEvents: 'all' as const },
        };
      });
  }, [result, reach, rowsByCard, openColumns, why, listRows, selected, path, center, select, walkTo, onOpenAsset, groupOf, mapping, onFinding, sets, cardHeights, overview]);
  return nodes;
}
