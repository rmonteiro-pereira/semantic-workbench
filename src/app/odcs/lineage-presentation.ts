import type { LineageGraph, LineageCard, LineageColumn, CardKind, AssetHitKind } from './lineage-types';
import { cardOfNode, foreignKeyHop, hopSentence } from './lineage-nodes';
// Rows of a card. A collapsed card shows the columns that matter: those on the selected path or
// matching the search, those with a line in the current view, and the keys. Small cards show every
// column. The rest sit behind one "+ N more columns" row, and an edge to a hidden column attaches
// to that row. An opened card lists every column in a scrolling list instead.
/** Cards with this many columns or fewer always show every column. */
export const SMALL_CARD = 8;
/** The most rows a collapsed card shows, unless a full pierce asks for every connected column. */
export const COLLAPSED_MAX = 14;
/** Cards with more columns than this get a filter box when they are opened. */
export const FILTER_AT = 30;
/** Returns the synthetic row identifier for hidden columns on a card. */
export const moreRowId = (card: string) => `${card}/#more`;
/** Says why a column is worth a row; lower ranks win a place first. */
export type ColumnWhy = { focus: ReadonlySet<string>; connected: ReadonlySet<string> };
const isKey = (column: LineageColumn) => column.badges.some(b => b.kind === 'pk' || b.kind === 'fk') || !!column.fk?.length;
function columnRank(column: LineageColumn, why: ColumnWhy) {
  if (why.focus.has(column.id)) return 0;
  if (why.connected.has(column.id)) return 1;
  return isKey(column) ? 2 : 3;
}
/** Chooses the rows of a card and the row an edge to each column attaches to. */
export function cardRows(card: LineageCard, why: ColumnWhy, options: { open?: boolean; uncapped?: boolean; maxRows?: number } = {}) {
  const all = card.columns;
  let rows = all;
  // A short pane lowers the row cap below a small card's size, so even a small card collapses to fit whole.
  const exceedsPaneBudget = options.maxRows !== undefined && all.length > options.maxRows;
  if (!options.open && (all.length > SMALL_CARD || exceedsPaneBudget)) {
    const ranked = all.map((column, index) => ({ column, index, rank: columnRank(column, why) }));
    const wanted = ranked.filter(x => x.rank < 3);
    const chosen = options.uncapped ? wanted : [...wanted].sort((a, b) => a.rank - b.rank || a.index - b.index).slice(0, options.maxRows ?? COLLAPSED_MAX);
    rows = chosen.sort((a, b) => a.index - b.index).map(x => x.column);
  }
  const shown = new Set(rows.map(r => r.id));
  return {
    rows,
    hidden: all.length - rows.length,
    filterable: all.length > FILTER_AT,
    port: (id: string) => (shown.has(id) || !all.some(c => c.id === id) ? id : moreRowId(card.id)),
  };
}
// The asset search: objects (name, physical name) and their columns, datasets and their fields,
// metrics (and, on the mapping canvas, concepts and their relationships); exact names first, then
// prefixes, then substrings; separators are ignored ("invoice line").
/** What a column of a card is called in search results: datasets have fields, concepts relationships. */
function columnHitKind(cardKind: CardKind): AssetHitKind {
  if (cardKind === 'dataset') return 'field';
  if (cardKind === 'concept') return 'relationship';
  return 'column';
}
/** Searches asset and column names, ranking exact matches before prefixes and substrings. */
export function findAssets(lineageGraph: LineageGraph, query: string, limit = 20) {
  const norm = (s: string) => s.toLowerCase().replace(/[\s_.-]+/g, '');
  const needle = norm(query);
  if (!needle) return [];
  const hits: { id: string; card: string; label: string; kind: AssetHitKind; rank: number }[] = [];
  const rank = (label: string) => {
    const name = norm(label);
    if (name === needle) {
      return 0;
    }
    if (name.startsWith(needle)) {
      return 1;
    }
    if (name.includes(needle)) {
      return 2;
    }
    return -1;
  };
  for (const card of lineageGraph.cards.values()) {
    const best = [card.label, card.detail ?? ''].map(rank).filter(x => x >= 0);
    if (best.length)
      hits.push({
        id: card.id,
        card: card.id,
        label: card.label,
        kind: card.kind,
        rank: Math.min(...best),
      });
    for (const col of card.columns) {
      const x = rank(col.path);
      if (x >= 0)
        hits.push({
          id: col.id,
          card: card.id,
          label: `${card.label}.${col.path}`,
          kind: columnHitKind(card.kind),
          rank: x + 0.5,
        });
    }
  }
  return hits.sort((a, b) => a.rank - b.rank || a.label.length - b.label.length || a.label.localeCompare(b.label)).slice(0, limit);
}

/** Chooses the contract object with the most lineage connections. */
export function defaultCenter(lineageGraph: LineageGraph) {
  const count = new Map<string, number>();
  for (const edge of lineageGraph.edges)
    for (const nodeId of [edge.from, edge.to]) {
      const cardId = cardOfNode(lineageGraph, nodeId);
      if (lineageGraph.cards.get(cardId)?.kind === 'object') count.set(cardId, (count.get(cardId) ?? 0) + 1);
    }
  const objects = [...lineageGraph.cards.values()].filter(c => c.kind === 'object');
  return objects.reduce((best, c) => ((count.get(c.id) ?? 0) > (count.get(best?.id ?? '') ?? -1) ? c : best), objects[0] as LineageCard | undefined)?.id ?? '';
}

/** One foreign key the view follows: the hop it belongs to and the sentence that names it. */
export type ForeignKeyStep = { hop: number; sentence: string; child: string; parent: string };
/** The tables the view reaches, by hop, and the foreign keys that connect them. */
export type ForeignKeyPath = { levels: string[][]; steps: ForeignKeyStep[] };
/** Lists the foreign keys between the tables of a view as plain sentences, grouped by the hop at
 * which the farther table joined, and the table names of each hop in order. */
export function foreignKeyPath(lineageGraph: LineageGraph, hops: ReadonlyMap<string, number>): ForeignKeyPath {
  const levels: string[][] = [];
  for (const [card, hop] of hops) {
    const label = lineageGraph.cards.get(card)?.label;
    if (label) (levels[hop] ??= []).push(label);
  }
  const steps: ForeignKeyStep[] = [];
  for (const edge of lineageGraph.edges) {
    const hop = foreignKeyHop(lineageGraph, edge);
    const from = cardOfNode(lineageGraph, edge.from);
    const to = cardOfNode(lineageGraph, edge.to);
    if (!hop || !hops.has(from) || !hops.has(to)) continue;
    const reached = Math.max(1, hops.get(from)!, hops.get(to)!);
    steps.push({
      hop: reached,
      sentence: hopSentence(hop),
      child: lineageGraph.cards.get(to)?.label ?? hop.child,
      parent: lineageGraph.cards.get(from)?.label ?? hop.parent,
    });
  }
  steps.sort((a, b) => a.hop - b.hop || a.sentence.localeCompare(b.sentence));
  return { levels: levels.map(names => names ?? []), steps };
}
