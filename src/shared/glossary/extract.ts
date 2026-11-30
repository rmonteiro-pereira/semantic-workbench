import type { inspect } from '../core/model';
import { odcsTerms } from './odcs';
import { ossieTerms } from './ossie';
import { rdfTerms } from './rdf';
import type { GlossaryTerm } from './term';
import { tesseraTerms } from './tessera';

/** Extracts glossary terms from the parsed source document. */
export function extractGlossary(model: ReturnType<typeof inspect>): GlossaryTerm[] {
  if (!('document' in model)) return rdfTerms(model.entities);
  if (model.kind === 'ODCS') return odcsTerms(model.document);
  if (model.format.family === 'tessera') return tesseraTerms(model.document);
  return ossieTerms(model.document);
}
