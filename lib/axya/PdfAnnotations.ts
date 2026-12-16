"use client";

import { useEffect, useSyncExternalStore } from "react";
import { toast } from "@razzui/ui/feedback/Toast";
import { createHighlightRow, deleteHighlightRow, listHighlightRows, updateHighlightRow, type HighlightRow } from "@/lib/api/pdfs";

/* Ported from Axya's frontend/lib/highlight-colors.ts and hooks/usePDFPanel.ts: six named highlight colors, highlights that are either plain or carry a comment, and one list per PDF, saved through the backend's highlight routes (below). */

/* Axya's six (frontend/lib/highlight-colors.ts), as options for the shared color picker. A highlight may also carry a custom hex. */
export const highlightColors = [
  { id: "yellow", name: "Yellow", value: "var(--highlight-yellow)" },
  { id: "green", name: "Green", value: "var(--highlight-green)" },
  { id: "blue", name: "Blue", value: "var(--highlight-blue)" },
  { id: "red", name: "Red", value: "var(--highlight-red)" },
  { id: "purple", name: "Purple", value: "var(--highlight-purple)" },
  { id: "orange", name: "Orange", value: "var(--highlight-orange)" },
] as const;
export type HighlightColor = string;
export const defaultHighlightColor: HighlightColor = "yellow";

/* Rectangles are percentages of the page box, so a highlight follows zoom and pane width without recomputation. The page scales its type with its own width (container units), which is what keeps percentages valid. Seeds carry only their text; the page resolves their rectangles once it has laid out. */
export type HighlightRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};
export type PdfHighlight = {
  id: string;
  pageNumber: number;
  text: string;
  rects?: HighlightRect[];
  tone: HighlightColor;
  note?: string;
  isComment: boolean;
  createdBy: string;
  /* The author's account id, for who may change the mark; left out on the website's demo marks. */
  authorId?: string;
  createdAt: string;
  /* Set when the comment's text changes after it was made, for the comment card's edited stamp. */
  editedAt?: string;
};

/* ---------- The highlights of real PDFs ---------- */

/* Each PDF's highlights and comments are the backend's (lib/api/pdfs.ts over /pdfs/:id/highlights): read the first time the reader shows the PDF, and written at once when someone highlights, recolors, edits a comment, or deletes. Every write is optimistic: the mark changes here first, and a refusal puts it back and shows the server's sentence in a toast. A mark made here keeps its local id until the server answers with its row; a change to it meanwhile waits for that answer. Everyone in the chat sees each other's marks when they next read the PDF (nothing syncs live). Times are ISO strings. */
export type PdfHighlightsStatus = "loading" | "ready" | "error";
type Store = Record<string, PdfHighlight[]>;
const initial: Store = {};
let store: Store = initial;
const statuses: Record<string, { status: PdfHighlightsStatus; error: string | null }> = {};
let statusVersion = 0;
let nextId = 1;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const read = () => store;
const readServer = () => initial;
function update(next: Store) {
  store = next;
  for (const listener of listeners) listener();
}
const messageOf = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);
/* Only a real PDF (a backend id) is read or written; anything else (the website's demo) keeps its marks here. */
const stored = (pdfId: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pdfId);

export function highlightOfRow(row: HighlightRow): PdfHighlight {
  const name = row.author ? row.author.full_name?.trim() || row.author.username : "Someone";
  return {
    id: row.id,
    pageNumber: row.page_number,
    text: row.text_content,
    rects: row.rects?.length ? row.rects : row.bounding_box ? [row.bounding_box] : undefined,
    tone: row.color === "#fbbf24" ? "yellow" : row.color,
    note: row.note ?? undefined,
    isComment: row.is_comment && Boolean(row.note),
    createdBy: name,
    authorId: row.author?.id ?? row.created_by,
    createdAt: row.created_at,
    editedAt: row.edited_at ?? undefined,
  };
}

function setStatus(pdfId: string, status: PdfHighlightsStatus, error: string | null = null) {
  statuses[pdfId] = { status, error };
  statusVersion += 1;
  update({ ...store });
}

/* Local ids whose create is on its way, with the server id it resolves to. */
const creating = new Map<string, Promise<string>>();
/* Marks changed here while a read of their PDF was on its way: the read's rows predate the change, so the mark as it is here (or its absence) stands. */
const touched: Record<string, Set<string>> = {};
const requested = new Set<string>();

function readPdf(pdfId: string) {
  touched[pdfId] = new Set();
  return listHighlightRows(pdfId).then(
    (rows) => {
      const local = store[pdfId] ?? [];
      const changed = touched[pdfId] ?? new Set<string>();
      delete touched[pdfId];
      /* A mark deleted here whose delete is still waiting on its Undo is on the server but not on the page. */
      const fresh = rows
        .filter((row) => !leaving.has(row.id))
        .map(highlightOfRow)
        .flatMap((row) => (changed.has(row.id) ? local.filter((entry) => entry.id === row.id) : [row]));
      const pending = local.filter((entry) => creating.has(entry.id));
      store = { ...store, [pdfId]: [...fresh, ...pending] };
      setStatus(pdfId, "ready");
    },
    (error: unknown) => {
      delete touched[pdfId];
      setStatus(pdfId, "error", messageOf(error, "Could not read the highlights."));
    },
  );
}

export function usePdfHighlights(pdfId: string) {
  useEffect(() => {
    if (!pdfId || !stored(pdfId) || requested.has(pdfId)) return;
    requested.add(pdfId);
    void readPdf(pdfId);
  }, [pdfId]);
  const all = useSyncExternalStore(subscribe, read, readServer);
  return all[pdfId] ?? none;
}
const none: PdfHighlight[] = [];

/* A PDF's marks as they are now, for code outside React. */
export const pdfHighlightsNow = (pdfId: string): PdfHighlight[] => store[pdfId] ?? none;

/* Whether a PDF's marks have been read: loading until the first answer for a real PDF, ready at once for any other. */
export function usePdfHighlightsStatus(pdfId: string): { status: PdfHighlightsStatus; error: string | null } {
  useSyncExternalStore(subscribe, () => statusVersion, () => 0);
  if (!stored(pdfId)) return { status: "ready", error: null };
  return statuses[pdfId] ?? { status: "loading", error: null };
}

/* Reads a PDF's marks again (after a failed read, or to see what others added). */
export function retryPdfHighlights(pdfId: string) {
  requested.add(pdfId);
  setStatus(pdfId, "loading");
  return readPdf(pdfId);
}

/* Sends a change; a refusal restores `before`, says what failed in the server's words, and reads the PDF again. */
function commit<T>(pdfId: string, change: string, before: PdfHighlight[], send: () => Promise<T>, done?: (value: T) => void) {
  if (!stored(pdfId)) return;
  send().then(done, (error: unknown) => {
    update({ ...store, [pdfId]: before });
    toast({ title: `Could not ${change}`, description: messageOf(error, "The change was not saved."), tone: "failure" });
    void readPdf(pdfId);
  });
}

/* The server id of a mark, waiting for its create when it is still on its way. */
const serverId = (id: string) => creating.get(id) ?? Promise.resolve(id);

export function addPdfHighlight(pdfId: string, highlight: Omit<PdfHighlight, "id" | "createdBy" | "createdAt" | "authorId">, author: { id: string | null; name: string }) {
  const before = store[pdfId] ?? [];
  const created: PdfHighlight = { ...highlight, id: `local-${nextId++}`, createdBy: author.name, authorId: author.id ?? undefined, createdAt: new Date().toISOString() };
  update({ ...store, [pdfId]: [...before, created] });
  if (!stored(pdfId)) return created.id;
  let settle: (id: string) => void = () => undefined;
  let fail: (reason: unknown) => void = () => undefined;
  const pending = new Promise<string>((resolve, reject) => {
    settle = resolve;
    fail = reject;
  });
  pending.catch(() => undefined);
  creating.set(created.id, pending);
  commit(
    pdfId,
    highlight.isComment ? "save the comment" : "save the highlight",
    before,
    () =>
      createHighlightRow({
        pdfId,
        pageNumber: highlight.pageNumber,
        textContent: highlight.text,
        rects: highlight.rects ?? [],
        color: highlight.tone,
        note: highlight.note,
        isComment: highlight.isComment,
      }).catch((error: unknown) => {
        creating.delete(created.id);
        fail(error);
        throw error;
      }),
    (row) => {
      creating.delete(created.id);
      settle(row.id);
      /* The mark takes its server id, keeping what changed here since. */
      update({ ...store, [pdfId]: (store[pdfId] ?? []).map((entry) => (entry.id === created.id ? { ...entry, id: row.id, createdAt: row.created_at } : entry)) });
    },
  );
  return created.id;
}

export function updatePdfHighlight(pdfId: string, id: string, patch: Partial<Pick<PdfHighlight, "tone" | "note">>) {
  const before = store[pdfId] ?? [];
  touched[pdfId]?.add(id);
  update({
    ...store,
    [pdfId]: before.map((entry) =>
      entry.id === id
        ? {
            ...entry,
            ...patch,
            isComment: patch.note !== undefined ? patch.note.trim() !== "" : entry.isComment,
            note: patch.note !== undefined ? patch.note.trim() || undefined : entry.note,
            editedAt: patch.note !== undefined && entry.isComment && patch.note.trim() !== "" && patch.note.trim() !== entry.note ? new Date().toISOString() : entry.editedAt,
          }
        : entry,
    ),
  });
  const body: { color?: string; note?: string | null } = {};
  if (patch.tone !== undefined) body.color = patch.tone;
  if (patch.note !== undefined) body.note = patch.note.trim() || null;
  commit(pdfId, patch.note !== undefined ? "save the comment" : "change the color", before, async () => updateHighlightRow(await serverId(id), body));
}

/* How long a deleted mark can be brought back, in ms: as long as its toast stays. */
export const HIGHLIGHT_UNDO_MS = 6000;

/* Marks deleted here whose delete has not gone to the server yet. A mark has no trash, so its delete waits out the toast: Undo within that time brings it back exactly as it was (same id, author, and dates), and nothing was ever sent. */
const leaving = new Map<string, { pdfId: string; mark: PdfHighlight; index: number; timer: ReturnType<typeof setTimeout> }>();

/* Puts a mark back where it was among the PDF's marks as they are now. */
function putBack(pdfId: string, mark: PdfHighlight, index: number) {
  const now = store[pdfId] ?? [];
  if (now.some((entry) => entry.id === mark.id)) return;
  update({ ...store, [pdfId]: [...now.slice(0, index), mark, ...now.slice(index)] });
}

/* Sends a waiting delete now. A refusal puts the mark back and says why in the server's words. */
function sendDelete(id: string) {
  const entry = leaving.get(id);
  if (!entry) return;
  clearTimeout(entry.timer);
  leaving.delete(id);
  if (!stored(entry.pdfId)) return;
  serverId(id)
    .then((rowId) => deleteHighlightRow(rowId))
    .catch((error: unknown) => {
      putBack(entry.pdfId, entry.mark, entry.index);
      toast({ title: `Could not ${entry.mark.isComment ? "delete the comment" : "delete the highlight"}`, description: messageOf(error, "The change was not saved."), tone: "failure" });
      void readPdf(entry.pdfId);
    });
}

/* Deletes a mark at once, with Undo in its toast for HIGHLIGHT_UNDO_MS; the server hears of it when that time is up, or when the page is left. */
export function removePdfHighlight(pdfId: string, id: string) {
  const before = store[pdfId] ?? [];
  const index = before.findIndex((entry) => entry.id === id);
  if (index < 0) return;
  const mark = before[index];
  touched[pdfId]?.add(id);
  update({ ...store, [pdfId]: before.filter((entry) => entry.id !== id) });
  toast({
    title: mark.isComment ? "Comment deleted" : "Highlight deleted",
    duration: HIGHLIGHT_UNDO_MS,
    action: {
      label: "Undo",
      onClick: () => {
        const entry = leaving.get(id);
        if (!entry) return;
        clearTimeout(entry.timer);
        leaving.delete(id);
        putBack(pdfId, mark, index);
      },
    },
  });
  leaving.set(id, { pdfId, mark, index, timer: setTimeout(() => sendDelete(id), HIGHLIGHT_UNDO_MS) });
}

/* Leaving the page sends every waiting delete, so closing the tab right after deleting a mark still deletes it. */
if (typeof window !== "undefined") window.addEventListener("pagehide", () => [...leaving.keys()].forEach(sendDelete));

/* Where a passage added to the chat came from (PdfAddToChat's `detail`): the document, and for a passage that is already a mark, its id and color. */
export function pdfChatDetail(
  documentId: string,
  highlight?: Pick<PdfHighlight, "id" | "tone">,
): { documentId: string; highlightId?: string; color?: string } {
  return highlight ? { documentId, highlightId: highlight.id, color: highlight.tone } : { documentId };
}

/* Ported from PDFTextSelectionMenu.mergeOverlappingRects: line boxes from one selection that overlap or sit on the same line collapse into one, so a highlight is a few bands rather than dozens of slivers. */
export function mergeRects(rects: HighlightRect[]): HighlightRect[] {
  const merged: HighlightRect[] = [];
  for (const rect of rects) {
    const target = merged.find((entry) => {
      const overlapY =
        Math.min(entry.y + entry.height, rect.y + rect.height) -
        Math.max(entry.y, rect.y);
      const sameLine = overlapY > Math.min(entry.height, rect.height) * 0.5;
      const touching =
        rect.x <= entry.x + entry.width + 0.5 &&
        entry.x <= rect.x + rect.width + 0.5;
      return sameLine && touching;
    });
    if (!target) {
      merged.push({ ...rect });
      continue;
    }
    const right = Math.max(target.x + target.width, rect.x + rect.width);
    const bottom = Math.max(target.y + target.height, rect.y + rect.height);
    target.x = Math.min(target.x, rect.x);
    target.y = Math.min(target.y, rect.y);
    target.width = right - target.x;
    target.height = bottom - target.y;
  }
  return merged;
}
