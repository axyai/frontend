import type { Platform } from "@razzui/ui/lib/keys";
import {
  bringToFront,
  clearSelection,
  copySelection,
  cutSelection,
  deleteSelection,
  duplicateSelection,
  getSelection,
  groupSelection,
  paste,
  redo,
  rotateSelectionBy,
  selectAll,
  sendToBack,
  undo,
  ungroupSelection,
} from "@/lib/eigennote/canvas/board";

/* The board's keys, written once in the neutral notation of @razzui/ui/lib/keys and matched against events here, following the frontend's useKeyboardShortcuts. Tool keys and zoom stay with their hosts. */

type BoardCommand = (document: string, page: string) => boolean;

const hasSelection = (document: string) => getSelection(document) !== null;
const onSelection = (action: (document: string) => void): BoardCommand => (document) => {
  if (!hasSelection(document)) return false;
  action(document);
  return true;
};

export const boardKeyBindings: readonly { keys: readonly string[]; run: BoardCommand }[] = [
  { keys: ["Mod+Shift+Z", "Mod+Y"], run: (document, page) => (redo(document, page), true) },
  { keys: ["Mod+Z"], run: (document, page) => (undo(document, page), true) },
  { keys: ["Mod+A"], run: (document, page) => (selectAll(document, page), true) },
  { keys: ["Mod+C"], run: onSelection(copySelection) },
  { keys: ["Mod+X"], run: onSelection(cutSelection) },
  { keys: ["Mod+V"], run: (document, page) => (paste(document, page), true) },
  { keys: ["Mod+D"], run: onSelection(duplicateSelection) },
  { keys: ["Mod+Shift+G"], run: onSelection(ungroupSelection) },
  { keys: ["Mod+G"], run: onSelection(groupSelection) },
  { keys: ["Mod+]"], run: onSelection(bringToFront) },
  { keys: ["Mod+["], run: onSelection(sendToBack) },
  { keys: ["Alt+ArrowRight"], run: onSelection((document) => rotateSelectionBy(document, 15)) },
  { keys: ["Alt+ArrowLeft"], run: onSelection((document) => rotateSelectionBy(document, -15)) },
  { keys: ["Alt+Shift+ArrowRight"], run: onSelection((document) => rotateSelectionBy(document, 1)) },
  { keys: ["Alt+Shift+ArrowLeft"], run: onSelection((document) => rotateSelectionBy(document, -1)) },
  { keys: ["Delete", "Backspace"], run: onSelection(deleteSelection) },
  { keys: ["Escape"], run: onSelection(clearSelection) },
];

type KeyEventLike = { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean };

/* Mod is Command on a Mac and Ctrl elsewhere; every modifier the shortcut does not name must be up. */
export function matchesShortcut(event: KeyEventLike, shortcut: string, platform: Platform) {
  const parts = shortcut.split("+");
  const key = parts[parts.length - 1];
  const mods = new Set(parts.slice(0, -1));
  const mod = platform === "mac" ? event.metaKey : event.ctrlKey;
  const ctrl = platform === "mac" ? event.ctrlKey : false;
  if (mod !== mods.has("Mod") || event.shiftKey !== mods.has("Shift") || event.altKey !== mods.has("Alt") || ctrl !== mods.has("Ctrl")) return false;
  if (platform !== "mac" && event.metaKey) return false;
  return key.length === 1 ? event.key.toUpperCase() === key.toUpperCase() : event.key === key;
}

/* Typing belongs to the field, as in the frontend's isInputFocused. */
export function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  if (target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']")) return true;
  return false;
}

/* Run the board command an event names, if any; true when it was handled and the caller should prevent the default. */
export function runBoardKey(event: KeyEventLike & { target: EventTarget | null }, platform: Platform, document: string, page: string) {
  if (isTypingTarget(event.target)) return false;
  for (const binding of boardKeyBindings) {
    if (binding.keys.some((shortcut) => matchesShortcut(event, shortcut, platform))) return binding.run(document, page);
  }
  return false;
}
