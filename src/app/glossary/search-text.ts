/** The words of a search and where they are in a text, under the same folding rule as the search index. */
import { foldText } from '../../shared/glossary/fold';

/** A piece of text, marked when it matched a search word. */
export type TextPiece = { text: string; matched: boolean };

/** One character's searchable form, folded one character at a time so each folded position maps back to the text. */
export function foldCharacter(character: string): string {
  return foldText(character);
}

/** The words a search looks for, folded, as the server splits them. */
export function searchWords(query: string): string[] {
  return (
    [...query]
      .map(foldCharacter)
      .join('')
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

/** The folded text and, for each folded position, the original character it came from. */
function foldWithOrigins(text: string): { folded: string; origins: number[] } {
  let folded = '';
  const origins: number[] = [];
  let offset = 0;
  for (const character of text) {
    const form = foldCharacter(character);
    for (let index = 0; index < form.length; index += 1) origins.push(offset);
    folded += form;
    offset += character.length;
  }
  origins.push(offset);
  return { folded, origins };
}

/** Marks every whole word of the text that a search word matches. */
export function highlightPieces(text: string, words: readonly string[]): TextPiece[] {
  const { folded, origins } = foldWithOrigins(text);
  const marked: boolean[] = Array.from({ length: text.length }, () => false);
  for (const word of words) {
    for (let at = folded.indexOf(word); at >= 0; at = folded.indexOf(word, at + 1)) {
      // The search matches whole words, so a word inside a longer word is not marked.
      const startsWord = at === 0 || !/[\p{L}\p{N}]/u.test(folded[at - 1]);
      const endsWord = at + word.length === folded.length || !/[\p{L}\p{N}]/u.test(folded[at + word.length]);
      if (!startsWord || !endsWord) continue;
      for (let position = origins[at]; position < origins[at + word.length]; position += 1) marked[position] = true;
    }
  }
  const pieces: TextPiece[] = [];
  for (let index = 0; index < text.length; index += 1) {
    const last = pieces.at(-1);
    if (last && last.matched === marked[index]) last.text += text[index];
    else pieces.push({ text: text[index], matched: marked[index] });
  }
  return pieces;
}

/** Whether a name is the search itself, ignoring accents, capitals and spacing. */
export function isExactName(name: string, query: string): boolean {
  return searchWords(name).join(' ') === searchWords(query).join(' ') && searchWords(query).length > 0;
}
