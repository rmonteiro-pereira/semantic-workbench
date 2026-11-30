import { addressKinds } from '../core/address-kinds';
import { structuredItems } from './structured';
import { isObject } from '../edit/source-text';
import { governanceOf, metricGovernanceOf } from '../governance/item-governance';
import { distinctTexts, type GlossaryTerm } from './term';

/** Extracts named Ossie items, using the supplied context property for extended documents. */
export function ossieTerms(document: Record<string, unknown>, contextProperty = 'ai_context'): GlossaryTerm[] {
  const terms: GlossaryTerm[] = [];
  for (const item of structuredItems(document)) {
    const value = item.value;
    const nameField = addressKinds[item.kind].nameField;
    if (nameField === null) continue;
    const name = value[nameField];
    if (typeof name !== 'string' || !name.trim()) continue;

    const context = value[contextProperty] ?? value.ai_context;
    const synonyms = isObject(context) && Array.isArray(context.synonyms) ? distinctTexts(context.synonyms).filter(text => text !== name) : [];
    const governance = item.kind === 'metric' ? metricGovernanceOf(value) : governanceOf(value);
    terms.push({
      address: item.address,
      kind: item.kind,
      name,
      labels: [],
      synonyms,
      definition: typeof value.description === 'string' ? value.description : '',
      status: governance.status ?? null,
    });
  }
  return terms;
}
