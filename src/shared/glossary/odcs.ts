import { structuredItems } from './structured';
import { isObject } from '../edit/source-text';
import { distinctTexts, type GlossaryTerm } from './term';

/** Extracts contract, schema object and property names and descriptions from ODCS. */
export function odcsTerms(document: Record<string, unknown>): GlossaryTerm[] {
  const terms: GlossaryTerm[] = [];
  for (const item of structuredItems(document)) {
    const value = item.value;
    if (typeof value.name !== 'string' || !value.name.trim()) continue;

    const description = value.description;
    const texts = isObject(description) ? [description.purpose, description.usage, description.limitations] : [description];
    terms.push({
      address: item.address,
      kind: item.kind,
      name: value.name,
      labels: [],
      synonyms: [],
      definition: distinctTexts(texts).join('\n\n'),
      status: typeof value.status === 'string' ? value.status : null,
    });
  }
  return terms;
}
