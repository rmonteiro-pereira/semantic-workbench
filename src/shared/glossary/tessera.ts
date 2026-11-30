import { AI_CONTEXT_PROPERTY } from '../tessera/additions/ai-context';
import { ossieTerms } from './ossie';

/** Extracts Tessera names and descriptions with synonyms from its agent context. */
export function tesseraTerms(document: Record<string, unknown>) {
  return ossieTerms(document, AI_CONTEXT_PROPERTY);
}
