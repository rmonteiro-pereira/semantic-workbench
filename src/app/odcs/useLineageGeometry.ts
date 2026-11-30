import { useMemo, useRef } from 'react';
import { cardOfNode, cardRows, selectionNodes, type LineageGraph, type ColumnWhy } from './lineage';
import type { useLineageReach } from './useLineageReach';
import { placeBoxes, type Box } from '../graph/incremental-layout';
import { cardHeight, cardGeometry, compactOverviewZoomFloor, CARD_W, HEADER_H, type LayoutCard, type LayoutEdge } from './lineage-layout';
import { kindOrder, planFirstView } from './lineage-view';
import { useLayout } from './useLineageLayout';
import type { useLineageLines } from './useLineageLines';
import type { StageSize } from '../graph/stage-size';
import { FIRST_VIEW_COLUMN_GAP, FIRST_VIEW_MARGIN, FIRST_VIEW_ROW_GAP, MIN_ZOOM, READABLE } from './useLineageViewport';

type Reach = ReturnType<typeof useLineageReach>;
type Rows = Map<string, ReturnType<typeof cardRows>>;

/** Lays out the first view and places later expansions beside their existing origins. */
export function useLineageGeometry({
  graph,
  reach,
  rowsByCard,
  openColumns,
  why,
  listRows,
  overview,
  stageSize,
  center,
  lines,
}: {
  graph: LineageGraph;
  reach: Reach;
  rowsByCard: Rows;
  openColumns: Set<string>;
  why: ColumnWhy;
  listRows: number;
  overview: boolean;
  stageSize: StageSize;
  center: string;
  lines: ReturnType<typeof useLineageLines>;
}) {
  const cardFor = (id: string) => graph.cards.get(id) ?? reach.groups.get(id)!;
  const allLayoutCards = useMemo<LayoutCard[]>(
    () =>
      [...reach.cards].map(id => {
        const rows = rowsByCard.get(id)!;
        if (openColumns.has(id)) {
          const columns = cardFor(id).columns.map(c => c.id);
          return {
            id,
            label: cardFor(id).label,
            overview,
            ...cardGeometry(cardFor(id), cardFor(id).columns),
            rows: columns,
            portRows: columns.filter(c => why.connected.has(c)),
            more: false,
            open: { filter: rows.filterable, visibleRows: listRows },
          };
        }
        const shown = rows.rows.map(r => r.id);
        return { id, label: cardFor(id).label, overview, ...cardGeometry(cardFor(id), rows.rows), rows: shown, portRows: shown, more: rows.hidden > 0 };
      }),
    [reach, rowsByCard, openColumns, why, listRows, overview],
  );
  const minimumZoom = useMemo(() => (overview ? compactOverviewZoomFloor(allLayoutCards) : MIN_ZOOM), [allLayoutCards, overview]);
  const cardHeights = useMemo(() => new Map(allLayoutCards.map(c => [c.id, cardHeight(c)])), [allLayoutCards]);
  // The first view frames the centre and the nearest cards that fit whole at a readable size.
  // Every card of the reach is still laid out, so the rest are a pan away and Fit shows them all.
  const firstViewCards = useMemo(() => [...reach.cards].filter(id => !reach.incremental.has(id)), [reach]);
  const framedCards = useMemo(() => {
    if (stageSize.width === 0 || reach.active.some(x => x.kind === 'pierce')) return null;
    const heights = new Map(firstViewCards.map(id => [id, cardHeights.get(id) ?? HEADER_H]));
    const cardLines = lines.map(l => ({ from: l.fromCard, to: l.toCard }));
    return planFirstView({
      centre: center,
      heights,
      lines: cardLines,
      rank: id => kindOrder(cardFor(id).kind),
      view: stageSize,
      zoom: READABLE,
      margin: FIRST_VIEW_MARGIN,
      cardWidth: CARD_W,
      columnGap: FIRST_VIEW_COLUMN_GAP,
      rowGap: FIRST_VIEW_ROW_GAP,
    });
  }, [stageSize, center, lines, reach, firstViewCards, cardHeights]);
  const layoutCards = useMemo(() => allLayoutCards.filter(c => !reach.incremental.has(c.id)), [allLayoutCards, reach]);
  const layoutCardsRef = useRef(allLayoutCards);
  layoutCardsRef.current = allLayoutCards;
  const layoutEdges = useMemo<LayoutEdge[]>(
    () => lines.filter(l => ![l.fromCard, l.toCard].some(c => reach.incremental.has(c))).map(l => ({ id: l.id, from: l.from, to: l.to, fromCard: l.fromCard, toCard: l.toCard })),
    [lines, reach],
  );
  const layoutPane = overview ? stageSize : undefined;
  const layoutKey = useMemo(() => JSON.stringify([layoutCards, layoutEdges.map(edge => edge.id), layoutPane]), [layoutCards, layoutEdges, layoutPane]);
  const { result: elk, busy } = useLayout(layoutCards, layoutEdges, layoutKey, layoutPane);
  // ELK positions, then each expansion's new cards beside their origin, in order; nothing placed
  // moves.
  const result = useMemo(() => {
    if (!elk) return null;
    const size = cardHeights;
    let boxes = new Map<string, Box>(Object.entries(elk.layout.positions).map(([id, p]) => [id, { x: p.x, y: p.y, w: CARD_W, h: size.get(id) ?? HEADER_H }]));
    for (const x of reach.active)
      if (x.kind === 'expand' && boxes.has(x.from)) {
        const fromCols = new Set(selectionNodes(graph, x.from));
        const items = x.nodes
          .filter(n => reach.incremental.has(n) && !boxes.has(n))
          .map(node => ({
            id: node,
            side: (graph.edges.some(e => fromCols.has(e.from) && cardOfNode(graph, e.to) === node) ? 1 : -1) as -1 | 1,
            w: CARD_W,
            h: size.get(node) ?? HEADER_H,
          }));
        boxes = placeBoxes(boxes, x.from, items);
      }
    return {
      key: elk.key,
      layout: {
        positions: Object.fromEntries([...boxes].map(([id, b]) => [id, { x: b.x, y: b.y }])),
        routes: elk.layout.routes,
      },
    };
  }, [elk, reach, cardHeights, graph]);
  return { allLayoutCards, minimumZoom, cardHeights, framedCards, layoutCardsRef, layoutKey, result, busy };
}
