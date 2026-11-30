import type { BadgeInfo } from '../components/PropertyBadges';
import type { LineageEdgeKind, MappingEdgeKind } from '../graph/edge-styles';
/** Pairs a project path with its parsed definition for lineage construction. */
export type ProjectFile = { path: string; data: any; project?: string };
/** Names an asset category rendered as a lineage card. */
export type CardKind = 'object' | 'dataset' | 'metric' | 'external' | 'concept';
/** What a search hit is: a card, or one of the rows inside a card. */
export type AssetHitKind = CardKind | 'field' | 'column' | 'relationship';
/** Describes a lineage row with identity, labels and property badges. */
export type LineageColumn = {
  id: string;
  path: string;
  type?: string;
  badges: BadgeInfo[];
  fk?: string[];
};
// Mapping cards (src/app/mappings/mapping-graph.ts) also carry card badges (Unmapped) and resolver
// findings.
/** Describes an asset and its visible lineage columns and findings. */
export type LineageCard = {
  id: string;
  kind: CardKind;
  label: string;
  file: string;
  detail?: string;
  columns: LineageColumn[];
  group?: string;
  governed?: boolean;
  badges?: BadgeInfo[];
  findings?: string[];
  missing?: boolean;
  /** Semantic datasets that copy this table, with the columns each one copies. */
  copies?: { dataset: string; columns: string[] }[];
};
// `via`: rows a mapping link passes through (highlighted with it); `bindings`: resolver binding
// ids.
/** Connects lineage nodes with optional intermediate rows and resolver binding identifiers. */
export type ColumnEdge = {
  from: string;
  to: string;
  kind: LineageEdgeKind | MappingEdgeKind;
  source: { file: string; path: (string | number)[] };
  ambiguous?: boolean;
  label?: string;
  via?: string[];
  bindings?: string[];
};
/** Collects asset cards, column edges and adjacency indexes for traversal. */
export type LineageGraph = {
  contract: string;
  cards: Map<string, LineageCard>;
  edges: ColumnEdge[];
  revision: string;
  unmatchedDatasets: number;
};
