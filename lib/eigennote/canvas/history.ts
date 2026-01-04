/* Undo and redo for one page, as Eigennote's canvasStore keeps them: a stack per page capped at 100 entries, a new edit clearing the redo stack. The frontend stores block deltas because rebuilding a Fabric canvas from a full snapshot was slow; here a page is an immutable array of immutable strokes, so an entry is the page before and after the edit, two references that share every untouched stroke, and undo is an assignment. */

export const MAX_HISTORY = 100;

export type HistoryEntry<T> = { before: T; after: T };
export type History<T> = { undo: readonly HistoryEntry<T>[]; redo: readonly HistoryEntry<T>[] };

export const emptyHistory = <T>(): History<T> => ({ undo: [], redo: [] });

export function pushHistory<T>(history: History<T>, entry: HistoryEntry<T>): History<T> {
  const undo = [...history.undo, entry];
  if (undo.length > MAX_HISTORY) undo.shift();
  return { undo, redo: [] };
}

/* The entry to revert and the history after taking it, or null when there is nothing to undo. */
export function takeUndo<T>(history: History<T>): { entry: HistoryEntry<T>; history: History<T> } | null {
  const entry = history.undo[history.undo.length - 1];
  if (!entry) return null;
  return { entry, history: { undo: history.undo.slice(0, -1), redo: [...history.redo, entry] } };
}

export function takeRedo<T>(history: History<T>): { entry: HistoryEntry<T>; history: History<T> } | null {
  const entry = history.redo[history.redo.length - 1];
  if (!entry) return null;
  return { entry, history: { undo: [...history.undo, entry], redo: history.redo.slice(0, -1) } };
}
