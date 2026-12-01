import type { LineageGraph, ColumnEdge } from './lineage-types';
// The card a node (column or card) belongs to. Ids contain file paths, so this is a lookup, not a
// parse.
/** Looks up a node's owning card without parsing identifiers that contain file paths. */
export function cardOfNode(graph: LineageGraph, node: string) {
  if (graph.cards.has(node)) return node;
  let owners = columnOwner.get(graph);
  if (!owners) {
    owners = new Map();
    for (const card of graph.cards.values()) for (const x of card.columns) owners.set(x.id, card.id);
    columnOwner.set(graph, owners);
  }
  return owners.get(node) ?? node;
}
/** Memoizes column ownership for each immutable graph. */
export const columnOwner = new WeakMap<LineageGraph, Map<string, string>>();
// A foreign key reads child to parent: the column that holds the key, then the column it points
// at. The lines on the canvas run the other way (parent to child, the workbench's reading of
// lineage), so the sentence, not the line, tells which table references which.
/** Names a column as `table.column`, or a card by its label. */
export function nodeName(graph: LineageGraph, node: string) {
  const owner = graph.cards.get(cardOfNode(graph, node));
  if (!owner) return node;
  const column = owner.columns.find(c => c.id === node);
  return column ? `${owner.label}.${column.path}` : owner.label;
}
/** Returns the existing visible card or row label without parsing its locator. */
export function nodeLabel(graph: LineageGraph, node: string): string {
  const card = graph.cards.get(cardOfNode(graph, node));
  return card?.columns.find(column => column.id === node)?.path ?? card?.label ?? node;
}
/** The two ends of a foreign key as `table.column` names. */
export type ForeignKeyHop = { child: string; parent: string };
/** Reads a foreign-key line as child to parent; returns null for any other kind of line. */
export function foreignKeyHop(graph: LineageGraph, edge: ColumnEdge): ForeignKeyHop | null {
  if (edge.kind !== 'foreign-key') return null;
  return { child: nodeName(graph, edge.to), parent: nodeName(graph, edge.from) };
}
/** Writes a hop as one plain sentence, such as `orders.customer_id → customers.id`. */
export const hopSentence = (hop: ForeignKeyHop) => `${hop.child} → ${hop.parent}`;
