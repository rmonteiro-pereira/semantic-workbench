import type { LineageGraph } from './lineage-types';
import { cardOfNode } from './lineage-nodes';
// Adjacency over node ids (columns and column-less cards).
const adjacency = new WeakMap<LineageGraph, { out: Map<string, number[]>; in: Map<string, number[]> }>();
function adj(lineageGraph: LineageGraph) {
  let lists = adjacency.get(lineageGraph);
  if (!lists) {
    lists = { out: new Map(), in: new Map() };
    lineageGraph.edges.forEach((e, i) => {
      (lists!.out.get(e.from) ?? lists!.out.set(e.from, []).get(e.from)!).push(i);
      (lists!.in.get(e.to) ?? lists!.in.set(e.to, []).get(e.to)!).push(i);
    });
    adjacency.set(lineageGraph, lists);
  }
  return lists;
}

/** Expands a selection to its column or the card and all of its columns. */
export function selectionNodes(lineageGraph: LineageGraph, id: string) {
  const lineageCard = lineageGraph.cards.get(id);
  return lineageCard ? [id, ...lineageCard.columns.map(x => x.id)] : [id];
}
// Path highlight: every node and edge upstream ('up'), downstream ('down') or both of the given
// nodes. 'both' is ancestors plus descendants, never siblings. Cycles terminate.
/** Finds ancestors, descendants or both without including siblings; cycles terminate. */
export function closure(lineageGraph: LineageGraph, ids: string[], direction: 'up' | 'down' | 'both' = 'both') {
  const lists = adj(lineageGraph);
  const nodes = new Set<string>(ids);
  const edgeSet = new Set<number>();
  const walk = (dir: 'up' | 'down') => {
    const seenHere = new Set<string>(ids);
    const queue = [...ids];
    while (queue.length) {
      const nodeId = queue.shift()!;
      for (const i of (dir === 'down' ? lists.out : lists.in).get(nodeId) ?? []) {
        edgeSet.add(i);
        const columnEdge = lineageGraph.edges[i];
        const next = dir === 'down' ? columnEdge.to : columnEdge.from;
        if (!seenHere.has(next)) {
          seenHere.add(next);
          nodes.add(next);
          queue.push(next);
        }
      }
    }
  };
  if (direction !== 'up') walk('down');
  if (direction !== 'down') walk('up');
  return { nodes, edges: edgeSet };
}
// The center reaches contract objects within the requested foreign-key hops in either direction.
// Other edge kinds include the full upstream and downstream chain. Objects one extra foreign-key
// hop away are counted as hidden on their visible neighbor.
/** Builds a neighborhood with bounded foreign-key hops and full non-key dependency chains. */
export function around(lineageGraph: LineageGraph, center: string, steps = 1) {
  const card = (n: string) => cardOfNode(lineageGraph, n);
  const shown = new Set<string>([center]);
  const nodes = selectionNodes(lineageGraph, center);
  // Upstream and downstream along every line kind except foreign keys.
  const flowOnly = (start: string[]) => {
    const adjacencyLists = adj(lineageGraph);
    const seenN = new Set(start);
    const queue = [...start];
    const cardsOut = new Set<string>();
    while (queue.length) {
      const nodeId = queue.shift()!;
      for (const [map, dir] of [
        [adjacencyLists.out, 'down'],
        [adjacencyLists.in, 'up'],
      ] as const)
        for (const i of map.get(nodeId) ?? []) {
          const columnEdge = lineageGraph.edges[i];
          if (columnEdge.kind === 'foreign-key') continue;
          const next = dir === 'down' ? columnEdge.to : columnEdge.from;
          cardsOut.add(card(next));
          if (!seenN.has(next)) {
            seenN.add(next);
            queue.push(next);
          }
        }
    }
    return cardsOut;
  };
  for (const cardId of flowOnly(nodes)) shown.add(cardId);
  // Foreign-key reach from the objects among the shown cards that the centre itself reads from.
  const objects = [...shown].filter(c => lineageGraph.cards.get(c)?.kind === 'object' || lineageGraph.cards.get(c)?.kind === 'external');
  const fkNeighbours = (cardId: string) => {
    const out = new Set<string>();
    for (const col of selectionNodes(lineageGraph, cardId)) {
      for (const i of adj(lineageGraph).out.get(col) ?? []) {
        const columnEdge = lineageGraph.edges[i];
        if (columnEdge.kind === 'foreign-key') out.add(card(columnEdge.to));
      }
      for (const i of adj(lineageGraph).in.get(col) ?? []) {
        const columnEdge = lineageGraph.edges[i];
        if (columnEdge.kind === 'foreign-key') out.add(card(columnEdge.from));
      }
    }
    out.delete(cardId);
    return out;
  };
  // The foreign-key hop at which each table joined the view; the tables the centre reads are hop 0.
  const hops = new Map<string, number>(objects.map(c => [c, 0]));
  let frontier = objects;
  for (let s = 0; s < steps; s++) {
    const next: string[] = [];
    for (const cardId of frontier)
      for (const neighbour of fkNeighbours(cardId))
        if (!shown.has(neighbour)) {
          shown.add(neighbour);
          hops.set(neighbour, s + 1);
          next.push(neighbour);
        }
    frontier = next;
  }
  const hidden = new Map<string, number>();
  for (const cardId of shown) {
    let hiddenCount = 0;
    if (lineageGraph.cards.get(cardId)?.kind === 'object' || lineageGraph.cards.get(cardId)?.kind === 'external') for (const x of fkNeighbours(cardId)) if (!shown.has(x)) hiddenCount++;
    if (hiddenCount) hidden.set(cardId, hiddenCount);
  }
  return { cards: shown, hidden, hops };
}
// The mapping canvas' reach: cards within `steps` lines of the centre in any direction, plus the
// cards holding rows a shown link passes through; neighbours one line further are counted as
// hidden on the card they connect to.
/** Builds a mapping neighborhood by edge distance, including intermediate join rows. */
export function aroundHops(lineageGraph: LineageGraph, center: string, steps = 1) {
  const card = (n: string) => cardOfNode(lineageGraph, n);
  const links = new Map<string, Set<string>>();
  const link = (cardId: string, otherCardId: string) => {
    if (cardId === otherCardId) return;
    (links.get(cardId) ?? links.set(cardId, new Set()).get(cardId)!).add(otherCardId);
    (links.get(otherCardId) ?? links.set(otherCardId, new Set()).get(otherCardId)!).add(cardId);
  };
  for (const edge of lineageGraph.edges) link(card(edge.from), card(edge.to));
  const shown = new Set([center]);
  let frontier = [center];
  for (let s = 0; s < steps; s++) {
    const next: string[] = [];
    for (const cardId of frontier)
      for (const neighbour of links.get(cardId) ?? [])
        if (!shown.has(neighbour)) {
          shown.add(neighbour);
          next.push(neighbour);
        }
    frontier = next;
  }
  // A metric binds to concepts and the datasets sit one link further. Its view also shows the
  // datasets of those concepts so that concept, dataset and metric read as one chain.
  if (lineageGraph.cards.get(center)?.kind === 'metric') {
    const datasets = new Set<string>();
    for (const cardId of shown) {
      for (const neighbour of links.get(cardId) ?? []) {
        if (lineageGraph.cards.get(neighbour)?.kind === 'dataset') datasets.add(neighbour);
      }
    }
    for (const dataset of datasets) shown.add(dataset);
  }
  for (const edge of lineageGraph.edges) if (edge.via && shown.has(card(edge.from)) && shown.has(card(edge.to))) for (const value of edge.via) shown.add(card(value));
  const hidden = new Map<string, number>();
  for (const cardId of shown) {
    let hiddenCount = 0;
    for (const x of links.get(cardId) ?? []) if (!shown.has(x)) hiddenCount++;
    if (hiddenCount) hidden.set(cardId, hiddenCount);
  }
  return { cards: shown, hidden };
}
