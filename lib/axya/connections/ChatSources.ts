import type { FilePlace } from "@/components/products/axya/connections/FileViewer";

/* Where linked files meet the chat page: a source that is lines of a linked file (how its chip, its card, and the References dialog word it), and what the desk is asked to show when it is pressed. The chat page calls these; nothing here draws. */

/* What a source carries when it is from a linked file. */
export type LinkedPlace = { fileId?: string | null; lineStart?: number | null; lineEnd?: number | null; detail?: string; openLabel?: string };

/* A linked file's place on a source, with the words for it: "Lines 12 to 40" in place of a page, and for a PDF kept with a project its page. The card's action is "Open lines": the numbers are said once, by the line above it. Nothing for any other source. */
export function linkedPlace(source: { fileId?: string | null; lineStart?: number | null; lineEnd?: number | null; page?: number | null }): LinkedPlace {
  if (!source.fileId) return {};
  const lines = source.lineStart ? (source.lineEnd && source.lineEnd > source.lineStart ? `Lines ${source.lineStart} to ${source.lineEnd}` : `Line ${source.lineStart}`) : null;
  return { fileId: source.fileId, lineStart: source.lineStart ?? null, lineEnd: source.lineEnd ?? null, ...(lines ? { detail: lines, openLabel: lines.startsWith("Lines") ? "Open lines" : "Open line" } : {}) };
}

/* The desk's item for a file: `file:<id>`, with `:<start>-<end>` for cited lines or `:p<page>` for a page, so the address returns to it. */
export function fileItem(place: FilePlace): string {
  const at = place.lineStart ? `:${place.lineStart}-${Math.max(place.lineStart, place.lineEnd ?? place.lineStart)}` : place.page ? `:p${place.page}` : "";
  return `file:${place.fileId}${at}`;
}

export function placeOfItem(item: string | null): FilePlace | null {
  const match = /^file:([0-9a-f-]{36})(?::(\d+)-(\d+)|:p(\d+))?$/i.exec(item ?? "");
  if (!match) return null;
  return { fileId: match[1], lineStart: match[2] ? Number(match[2]) : null, lineEnd: match[3] ? Number(match[3]) : null, page: match[4] ? Number(match[4]) : null };
}

/* The desk's item for the list of what the chat is linked to. */
export const SOURCES_ITEM = "sources";

/* A linked file's snippet as its card shows it: LaTeX's own display and inline delimiters become dollar signs, so the card typesets the formula instead of showing its brackets. Any other source's snippet is left as it is. */
export function linkedSnippet(source: { fileId?: string | null }, snippet: string): string {
  if (!source.fileId) return snippet;
  return snippet.replace(/\\\[\s*|\s*\\\]|\\\(|\\\)/g, "$");
}

/* Lines chosen in the file viewer, as the next question carries them: the file, its first and last line, and the words chosen (at most 4,000 characters, as the server takes). */
export type FileQuote = { fileId: string; path: string; lineStart: number; lineEnd: number; text: string };

/* The quote for a selection that runs from line `a` to line `b` (either way round) of a file; null when nothing but space was chosen. */
export function fileQuoteOf(file: { id: string; path: string }, a: number, b: number, selected: string): FileQuote | null {
  const unified = selected.replace(/\r\n?/g, "\n");
  /* Leading line breaks and trailing space off by hand: `\s+$` re-reads a run of spaces from each of its characters. */
  let start = 0;
  while (unified[start] === "\n") start += 1;
  const text = unified.slice(start).trimEnd();
  if (!text.trim() || !Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < 1) return null;
  return { fileId: file.id, path: file.path, lineStart: Math.min(a, b), lineEnd: Math.max(a, b), text: text.slice(0, 4000) };
}

/* A file quote on the composer, as the stream's quote. */
export function fileQuoteBody(item: { kind: string; fileId?: string; lineStart?: number | null; lineEnd?: number | null; page?: number; text: string }) {
  if (item.kind !== "file" || !item.fileId || !item.text.trim()) return null;
  if (item.lineStart && item.lineStart > 0) return { source_file_id: item.fileId, line_start: item.lineStart, line_end: Math.max(item.lineStart, item.lineEnd ?? item.lineStart), text: item.text.slice(0, 4000) };
  return { source_file_id: item.fileId, page: Math.max(1, item.page ?? 1), text: item.text.slice(0, 4000) };
}

/* A file's name for its chip: the last part of its path. */
export const fileNameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1) || path;

/* The words a citation into a project's PDF quoted, by the desk item that opens it, so the viewer marks them on the page (an address carries only the page). Kept for the page's life. */
const cited = new Map<string, string>();
export function notePassage(item: string, text: string) {
  if (text.trim()) cited.set(item, text.replace(/…$/, ""));
}
export const passageOf = (item: string): string | null => cited.get(item) ?? null;
