import { useMemo } from 'react';
import { cardOfNode, cardRows, type LineageGraph, type ColumnWhy } from './lineage';
import type { useLineageReach } from './useLineageReach';

import { COLLAPSED_MAX } from './lineage';
import { HEADER_H, ROW_H, MORE_H, FILTER_H, FOOT_H, LIST_ROWS } from './lineage-layout';
import { FIRST_VIEW_MARGIN, READABLE } from './useLineageViewport';

type Reach = ReturnType<typeof useLineageReach>;
type Path = { nodes: Set<string>; edges: Set<number> } | null;

// A card must fit the pane whole, so a short pane (a phone) shows fewer rows per card.
function rowBudget(paneHeight: number) {
  if (paneHeight === 0) return { maxRows: COLLAPSED_MAX, listRows: LIST_ROWS };
  const room = paneHeight / READABLE - 2 * FIRST_VIEW_MARGIN - HEADER_H;
  return {
    maxRows: Math.min(COLLAPSED_MAX, Math.max(3, Math.floor((room - MORE_H) / ROW_H))),
    listRows: Math.min(LIST_ROWS, Math.max(3, Math.floor((room - FILTER_H - FOOT_H) / ROW_H))),
  };
}
/** Chooses visible rows from connected columns, the selected path and search hits. */
export function useLineageRows({
  graph,
  reach,
  path,
  results,
  openColumns,
  paneHeight,
}: {
  graph: LineageGraph;
  reach: Reach;
  path: Path;
  results: { id: string }[];
  openColumns: Set<string>;
  paneHeight: number;
}) {
  const cardFor = (id: string) => graph.cards.get(id) ?? reach.groups.get(id)!;
  const shownCard = (id: string) => reach.alias.get(id) ?? id;
  // Columns that earn a row on a collapsed card: those with a line in the view, and those on the
  // selected path or matching the search.
  const why = useMemo<ColumnWhy>(() => {
    const connected = new Set<string>();
    for (const edge of graph.edges) {
      const from = shownCard(cardOfNode(graph, edge.from));
      const to = shownCard(cardOfNode(graph, edge.to));
      if (!reach.cards.has(from) || !reach.cards.has(to)) continue;
      connected.add(edge.from);
      connected.add(edge.to);
    }
    const focus = new Set<string>(path?.nodes);
    for (const hit of results) focus.add(hit.id);
    return { focus, connected };
  }, [graph, reach, path, results]);
  const pierced = reach.active.some(x => x.kind === 'pierce');
  const { maxRows, listRows } = rowBudget(paneHeight);
  const rowsByCard = useMemo(() => {
    const out = new Map<string, ReturnType<typeof cardRows>>();
    for (const id of reach.cards) {
      const open = openColumns.has(id);
      out.set(id, cardRows(cardFor(id), why, { open, uncapped: pierced, maxRows }));
    }
    return out;
  }, [graph, reach, why, openColumns, pierced, maxRows]);
  return { why, listRows, rowsByCard };
}
