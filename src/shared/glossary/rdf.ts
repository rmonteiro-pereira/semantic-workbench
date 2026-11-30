import type { Entity } from '../core/model';
import { isObject } from '../edit/source-text';
import { distinctTexts, type GlossaryTerm } from './term';

const RDFS = 'http://www.w3.org/2000/01/rdf-schema#';
const SKOS = 'http://www.w3.org/2004/02/skos/core#';

function literals(definition: Record<string, unknown>, predicate: string): string[] {
  const values = definition[predicate];
  if (!Array.isArray(values)) return [];
  return distinctTexts(values.flatMap(value => (isObject(value) && value.type === 'Literal' ? [value.value] : [])));
}

/** Extracts named RDF resources using their existing resource IRIs as locators. */
export function rdfTerms(entities: readonly Entity[]): GlossaryTerm[] {
  return entities.flatMap(entity => {
    if (!entity.rdfIri || !isObject(entity.definition)) return [];
    const definition = entity.definition;
    const labels = distinctTexts([...literals(definition, SKOS + 'prefLabel'), ...literals(definition, RDFS + 'label')]);
    const name = labels[0] ?? entity.rdfIri.slice(entity.namespace?.iri.length ?? 0);
    if (!name) return [];
    return [
      {
        address: entity.rdfIri,
        kind: entity.kind,
        name,
        labels: labels.filter(label => label !== name),
        synonyms: literals(definition, SKOS + 'altLabel').filter(synonym => synonym !== name),
        definition: literals(definition, SKOS + 'definition').join('\n\n'),
        status: null,
      },
    ];
  });
}
