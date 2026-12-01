import { useMemo } from 'react';
import { cardOfNode, foreignKeyPath, type LineageGraph } from './lineage';
import type { LegendKind } from './LineageLegend';
import type { useLineageReach } from './useLineageReach';
import type { useLineageLines } from './useLineageLines';
import type { useLayout } from './useLineageLayout';
/** Derives the selected path, asset legend and foreign-key summary of the visible canvas. */
export function useLineageSummary({
  graph,
  reach,
  path,
  result,
  selected,
  mapping,
  lines,
}: {
  graph: LineageGraph;
  reach: ReturnType<typeof useLineageReach>;
  path: { nodes: Set<string>; edges: Set<number> } | null;
  result: ReturnType<typeof useLayout>['result'];
  selected: string;
  mapping: boolean;
  lines: ReturnType<typeof useLineageLines>;
}) {
  const cardFor = (id: string) => graph.cards.get(id) ?? reach.groups.get(id)!;
  // The selected path in lineage order: upstream cards first (by layout x), then rows in order.
  const summary = useMemo(() => {
    if (!path) return [];
    const items: { id: string; label: string; x: number; y: number; kind: string }[] = [];
    for (const node of path.nodes) {
      const cid = cardOfNode(graph, node);
      const lineageCard = graph.cards.get(cid);
      if (!lineageCard || !reach.cards.has(cid)) continue;
      const col = lineageCard.columns.find(x => x.id === node);
      if (!col && node !== cid) continue;
      if (!col && lineageCard.columns.length && path.nodes.size > 1 && node === cid && selected !== cid) continue;
      const pos = result?.layout.positions[cid] ?? { x: 0, y: 0 };
      items.push({
        id: node,
        label: col ? `${lineageCard.label}.${col.path}` : lineageCard.label,
        x: pos.x,
        y: pos.y + (col ? lineageCard.columns.indexOf(col) : 0),
        kind: lineageCard.kind,
      });
    }
    return items.sort((a, b) => a.x - b.x || a.y - b.y);
  }, [path, graph, reach, result, selected]);
  const legendKinds = useMemo(() => {
    if (mapping)
      return (['concept', 'dataset', 'field', 'metric'] as LegendKind[]).filter(x =>
        [...reach.cards].some(id => {
          const k = cardFor(id).kind;
          return k === x || (x === 'field' && k === 'dataset');
        }),
      );
    const kinds = new Set<LegendKind>();
    for (const id of reach.cards) {
      const lineageCard = cardFor(id);
      kinds.add(lineageCard.kind === 'external' ? 'external' : (lineageCard.kind as LegendKind));
      if (lineageCard.kind === 'dataset') kinds.add('field');
    }
    return (['object', 'dataset', 'field', 'metric', 'external'] as LegendKind[]).filter(x => kinds.has(x));
  }, [reach, graph, mapping]);
  const legendLines = useMemo(() => {
    if (!mapping) return undefined;
    const kinds = new Set(lines.map(l => l.kind));
    return (['object', 'referent', 'link', 'measures', 'of'] as const).filter(k => kinds.has(k));
  }, [lines, mapping]);
  const foreignKeys = useMemo(() => (reach.hops ? foreignKeyPath(graph, reach.hops) : null), [graph, reach.hops]);
  return { summary, legendKinds, legendLines, foreignKeys };
}
