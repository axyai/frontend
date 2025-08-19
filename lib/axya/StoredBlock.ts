/* Reading and leaving out the one-line fenced JSON blocks a reply is stored with (```fusion, ```grounding, ```research), in time that grows with the length of the text and no faster: the page's copy of the server's backend/src/ai/stored-block.ts. A reply's text is whatever a model wrote, up to 200,000 characters, and these run on every reply of a chat each time it is drawn; a pattern that begins with "any number of line breaks" re-reads a run of line breaks from each of its characters, so a reply of nothing but line breaks froze the tab of everyone in the chat. The line breaks around a block are walked over by hand instead. */

const blockOf = (fence: string, flags = "") => new RegExp(`\`\`\`${fence}\\n([^\\n]*)\\n\`\`\`\\n*`, flags);

/* The JSON line of the first block with this fence; null when there is none. */
export function blockJson(text: string, fence: string): string | null {
  return blockOf(fence).exec(text)?.[1] ?? null;
}

/* The first block with this fence, with the line breaks before and after it, as it appears in the text; null when there is none. */
export function blockWithBreaks(text: string, fence: string): { start: number; end: number } | null {
  const match = blockOf(fence).exec(text);
  if (!match) return null;
  let start = match.index;
  while (start > 0 && text[start - 1] === "\n") start -= 1;
  return { start, end: match.index + match[0].length };
}

/* The text with the first block of this fence left out: the block, with the line breaks before and after it, becomes one line break. */
export function withoutBlock(text: string, fence: string): string {
  const at = blockWithBreaks(text, fence);
  return at ? `${text.slice(0, at.start)}\n${text.slice(at.end)}` : text;
}
