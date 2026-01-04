/* What is selected in each open panel, read when the person asks about it: each editor registers how to read its own selection (a note's text, a code panel's lines, a graph's expression, a whiteboard's chosen objects), and "Ask about this" sends that part with the panel. Module memory; nothing is stored. */

const readers = new Map<string, () => string>();

/* Registers how to read a panel's selection; returns the unregister. */
export function setPanelSelection(id: string, read: () => string) {
  readers.set(id, read);
  return () => {
    if (readers.get(id) === read) readers.delete(id);
  };
}

/* The panel's selection now, trimmed, or an empty string. */
export function panelSelection(id: string): string {
  try {
    return readers.get(id)?.().trim() ?? "";
  } catch {
    return "";
  }
}
