import { useMemo } from 'react';
import { cardOfNode, cardRows, type LineageGraph } from './lineage';
import type { useLineageReach } from './useLineageReach';
import type { useLayout } from './useLineageLayout';
import type { EdgeKind } from '../graph/edge-styles';
import { buildLineLabels, type LineLabel } from './edge-labels';
import type { LayoutCard } from './lineage-layout';

type Reach = ReturnType<typeof useLineageReach>;
type Path = { nodes: Set<string>; edges: Set<number> } | null;
type Rows = Map<string, ReturnType<typeof cardRows>>;
type Result = ReturnType<typeof useLayout>['result'];

const BUNDLE_AT = 8;
/** Identifies a bundled connection when its line is opened. */
export const BUNDLE_PREFIX = 'bundle:';
/** Bundles visible column edges while preserving selected paths and split pairs. */
export function useLineageLines({ graph, reach, rowsByCard, path, splitPairs }: { graph: LineageGraph; reach: Reach; rowsByCard: Rows; path: Path; splitPairs: Set<string> }) {
  const shownCard = (id: string) => reach.alias.get(id) ?? id;
  const lines = useMemo(() => {
    const out = new Map<
      string,
      {
        id: string;
        from: string;
        to: string;
        fromCard: string;
        toCard: string;
        kind: EdgeKind;
        onPath: boolean;
        count: number;
        edges: number[];
      }
    >();
    graph.edges.forEach((edge, i) => {
      const fc = shownCard(cardOfNode(graph, edge.from));
      const tc = shownCard(cardOfNode(graph, edge.to));
      if (!reach.cards.has(fc) || !reach.cards.has(tc) || (fc === tc && edge.from === edge.to)) return;
      const from = reach.groups.has(fc) ? fc : rowsByCard.get(fc)!.port(edge.from);
      const to = reach.groups.has(tc) ? tc : rowsByCard.get(tc)!.port(edge.to);
      const key = `${from}>${to}>${edge.kind}`;
      const on = !!path?.edges.has(i);
      const x = out.get(key);
      if (x) {
        x.count++;
        x.edges.push(i);
        x.onPath ||= on;
      } else
        out.set(key, {
          id: key,
          from,
          to,
          fromCard: fc,
          toCard: tc,
          kind: edge.kind,
          onPath: on,
          count: 1,
          edges: [i],
        });
    });
    // Bundle per card pair when nothing on it is selected (edge case "a column read by many
    // fields").
    const pairs = new Map<string, typeof out extends Map<any, infer V> ? V[] : never>();
    for (const line of out.values()) {
      const key = `${line.fromCard}>${line.toCard}>${line.kind}`;
      (pairs.get(key) ?? pairs.set(key, []).get(key)!).push(line);
    }
    const bundled: typeof out extends Map<any, infer V> ? V[] : never = [];
    for (const [key, ls] of pairs) {
      if (ls.length >= BUNDLE_AT && !ls.some(l => l.onPath) && !splitPairs.has(key)) {
        const first = ls[0];
        bundled.push({
          id: BUNDLE_PREFIX + key,
          from: first.fromCard,
          to: first.toCard,
          fromCard: first.fromCard,
          toCard: first.toCard,
          kind: first.kind,
          onPath: false,
          count: ls.reduce((a, l) => a + l.count, 0),
          edges: ls.flatMap(l => l.edges),
        });
      } else bundled.push(...ls);
    }
    return bundled;
  }, [graph, reach, rowsByCard, path, splitPairs]);
  return lines;
}
/** Builds the labels and React Flow edges for the positioned lineage cards. */
export function useLineageEdges({
  result,
  mapping,
  overview,
  allLayoutCards,
  cardHeights,
  openColumns,
  lines,
  graph,
  path,
}: {
  result: Result;
  mapping: boolean;
  overview: boolean;
  allLayoutCards: LayoutCard[];
  cardHeights: Map<string, number>;
  openColumns: Set<string>;
  lines: ReturnType<typeof useLineageLines>;
  graph: LineageGraph;
  path: Path;
}) {
  const lineLabels = useMemo(() => {
    if (!result || (mapping && !overview)) return new Map<string, LineLabel>();
    const layoutCards = new Map(allLayoutCards.map(c => [c.id, c]));
    return buildLineLabels(
      {
        graph,
        mapping,
        positions: result.layout.positions,
        routes: result.layout.routes,
        layoutCards,
        heights: cardHeights,
        scrolling: openColumns,
      },
      lines,
    );
  }, [result, mapping, overview, allLayoutCards, cardHeights, openColumns, lines, graph]);
  const edges = useMemo(() => {
    const lanes = new Map<string, number>();
    return lines
      .filter(l => result?.layout.positions[l.fromCard] && result.layout.positions[l.toCard])
      .map(line => ({
        id: line.id,
        source: line.fromCard,
        target: line.toCard,
        sourceHandle: line.from + ':out',
        targetHandle: line.to + ':in',
        type: 'lineage',
        data: {
          kind: line.kind,
          onPath: line.onPath,
          dim: !!path && !line.onPath,
          count: line.count,
          from: line.from,
          to: line.to,
          label: mapping && !overview && line.count === 1 ? graph.edges[line.edges[0]].label : undefined,
          lineLabel: lineLabels.get(line.id),
          route: result?.layout.routes[line.id],
          lane: (() => {
            const key = line.from + '>' + line.to;
            const lane = lanes.get(key) ?? 0;
            lanes.set(key, lane + 1);
            return lane;
          })(),
        },
      }));
  }, [lines, result, path, graph, mapping, overview, lineLabels]);
  return edges;
}
