/**
 * How the glossary compares text: lower case, without accents or other combining marks, and with
 * the Greek final sigma read as a sigma. The search index stores text in this form and the browser
 * marks matched words with the same rule, so both always agree.
 */
export function foldText(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ς', 'σ');
}
