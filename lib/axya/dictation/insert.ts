/* Where dictated words land in a draft: in place of the selection (or at the caret), with a space on either side where the words would otherwise run into what is already typed. Nothing else is changed: the words arrive as the transcriber wrote them, mathematics included, in plain words for the model to read. */

/* A space goes before the words unless they start the draft, follow white space, or follow an opening bracket or quote. */
const opens = /[\s([{"'“‘]$/;
/* A space goes after them unless they end the draft or are followed by white space, closing punctuation, or a closing bracket or quote. */
const closes = /^[\s.,;:!?)\]}"'”’]/;

/* The dictated words as they should be typed between `before` and `after`. */
export function dictatedPiece(before: string, after: string, words: string): string {
  const text = words.trim();
  if (!text) return "";
  const lead = before && !opens.test(before) ? " " : "";
  const trail = after && !closes.test(after) ? " " : "";
  return `${lead}${text}${trail}`;
}

/* The draft after dictation, and where the caret sits: straight after the words (before the space that separates them from what follows). */
export function insertDictated(value: string, start: number, end: number, words: string): { value: string; caret: number } {
  const from = Math.max(0, Math.min(start, end, value.length));
  const to = Math.max(from, Math.min(Math.max(start, end), value.length));
  const before = value.slice(0, from);
  const after = value.slice(to);
  const piece = dictatedPiece(before, after, words);
  if (!piece) return { value, caret: to };
  const trailing = piece.endsWith(" ") && after ? 1 : 0;
  return { value: before + piece + after, caret: before.length + piece.length - trailing };
}
