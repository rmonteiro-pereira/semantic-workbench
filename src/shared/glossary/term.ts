import type { Address } from '../core/item-address';

/** Searchable vocabulary for one source item, identified by a structured locator or RDF IRI. */
export type GlossaryTerm = {
  address: Address | string;
  kind: string;
  name: string;
  labels: string[];
  synonyms: string[];
  definition: string;
  status: string | null;
};

/** Keeps distinct nonempty text values in source order. */
export function distinctTexts(values: unknown[]): string[] {
  return [...new Set(values.filter((value): value is string => typeof value === 'string' && value.trim() !== ''))];
}
