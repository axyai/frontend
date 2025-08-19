"use client";

import { useSyncExternalStore } from "react";

/* What the next message of a chat will carry besides its text: a PDF highlight, a panel, or a whole PDF, as chips above the composer (products/axya/ContextChip.tsx). A module-memory store keyed by the chat's key (ChatPage's thread key: a chat id, or "draft" for Home), so items survive a remount of the panel and are gone on reload; nothing here is sent anywhere.

API, for the chat page and any panel host:
- `ContextItem` is `{ id, kind, text, preview?, fileName?, page?, color?, panel? }`. `kind` is "highlight", "panel", or "pdf"; `text` is what goes with the message (the passage, the panel's summary); `preview` is the one line the chip shows when it differs from `text`; `color` is a highlight color id from lib/axya/PdfAnnotations.ts (`highlightColors`) or a custom hex; `panel` names the panel a "panel" item came from.
- `addContextItem(chatKey, item)` adds an item at the end, once: an id already in the chat's list is left as it is (returns false).
- `removeContextItem(chatKey, id)`, `clearContextItems(chatKey)`.
- `takeContextItems(chatKey)` returns the items and clears the list, for the send that carries them.
- `useContextItems(chatKey)` reads the list (the same array until it changes), and `contextItemsOf(chatKey)` reads it outside React.
- `highlightContextItem(text, page, fileName, detail?)` builds the highlight item for what the PDF panel's Add to chat hands its host.

The PDF panel never writes here itself: it hands a highlight to its host through `onAddToChat(text, page, fileName, detail?)`, and the chat page turns that into a "highlight" item. */

export type ContextItemKind = "highlight" | "panel" | "pdf" | "transcript" | "file";

export type ContextItem = {
  id: string;
  kind: ContextItemKind;
  text: string;
  preview?: string;
  fileName?: string;
  page?: number;
  color?: string;
  panel?: string;
  /* For a passage from a real PDF: the PDF's id (what the message's quote names), the highlight it came from, and, on a sent message, its offsets in the server's text of the page. */
  pdfId?: string;
  highlightId?: string;
  start?: number | null;
  end?: number | null;
  /* For a panel from beside the chat: its id and kind (what the message's `panels` names), and the part of it the person selected, when they chose one. */
  panelId?: string;
  panelKind?: string;
  selection?: string;
  /* For a stretch of a recording's transcript (kind "transcript"): the recording (what the message's quote names; `fileName` is its title) and when the stretch starts and ends in it, in milliseconds. */
  recordingId?: string;
  startMs?: number | null;
  endMs?: number | null;
  /* For lines of a linked file chosen in the file viewer (kind "file"): the file (one version of it; `fileName` is its path) and its first and last line. */
  fileId?: string;
  lineStart?: number | null;
  lineEnd?: number | null;
};

const none: readonly ContextItem[] = [];
const lists = new Map<string, readonly ContextItem[]>();
const listeners = new Set<() => void>();

function publish(chatKey: string, next: readonly ContextItem[]) {
  if (next.length === 0) lists.delete(chatKey);
  else lists.set(chatKey, next);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function contextItemsOf(chatKey: string): readonly ContextItem[] {
  return lists.get(chatKey) ?? none;
}

export function addContextItem(chatKey: string, item: ContextItem): boolean {
  const current = contextItemsOf(chatKey);
  if (current.some((entry) => entry.id === item.id)) return false;
  publish(chatKey, [...current, item]);
  return true;
}

export function removeContextItem(chatKey: string, id: string) {
  const current = contextItemsOf(chatKey);
  if (!current.some((entry) => entry.id === id)) return;
  publish(
    chatKey,
    current.filter((entry) => entry.id !== id),
  );
}

export function takeContextItems(chatKey: string): ContextItem[] {
  const current = contextItemsOf(chatKey);
  if (current.length > 0) publish(chatKey, none);
  return [...current];
}

/* A short stable key for a passage, so adding the same selection twice gives one chip. */
function passageKey(text: string) {
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) hash = (hash * 31 + text.charCodeAt(index)) | 0;
  return (hash >>> 0).toString(36);
}

/* The highlight item for a passage the PDF panel's Add to chat hands its host (`onAddToChat(text, page, fileName, detail?)`): keyed by the mark when the passage already is one, so it is added once, and by the passage otherwise; in the mark's color when it has one. */
export function highlightContextItem(text: string, page: number, fileName: string, detail?: { documentId: string; highlightId?: string; color?: string }): ContextItem {
  return {
    id: detail?.highlightId || `passage-${fileName}-${page}-${passageKey(text)}`,
    kind: "highlight",
    text,
    fileName,
    page,
    color: detail?.color,
    pdfId: detail?.documentId,
    highlightId: detail?.highlightId || undefined,
  };
}

export function useContextItems(chatKey: string): readonly ContextItem[] {
  return useSyncExternalStore(
    subscribe,
    () => contextItemsOf(chatKey),
    () => none,
  );
}
