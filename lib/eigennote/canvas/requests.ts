import { getPageObjects } from "@/lib/eigennote/canvas/board";
import { objectBounds } from "@/lib/eigennote/canvas/objects";
import type { XY } from "@/lib/eigennote/canvas/geometry";
import { A4_PAGE, type PageBox } from "@/lib/eigennote/canvas/strokes";

/* Asks a sheet to open one of its own dialogs from outside it. A calculation is not a drawing tool, so nothing on the toolbar starts one; the Note options menu's Insert calculation does, by asking the current page's sheet, which owns CalcDialog beside the LaTeX one. Nothing is stored: a request goes to the sheet that is listening for that page and is forgotten, and with no sheet listening (a viewer, a page that is not mounted) it reports that nobody answered. The listening sheet works out where the calculation goes from its own page box (nextCalcPlace). */

type Handler = () => void;
const handlers = new Map<string, Set<Handler>>();
const keyOf = (document: string, page: string) => `${document}\u0000${page}`;

/* A sheet listens for requests aimed at its page; the returned function stops it. */
export function onCalcRequest(document: string, page: string, handler: Handler) {
  const key = keyOf(document, page);
  let group = handlers.get(key);
  if (!group) {
    group = new Set();
    handlers.set(key, group);
  }
  group.add(handler);
  return () => {
    group.delete(handler);
    if (group.size === 0 && handlers.get(key) === group) handlers.delete(key);
  };
}

/* Left margin and first row of a calculation the menu inserts, and the gap under the last one already on the page. */
const START: XY = { x: 80, y: 140 };
const GAP = 16;

/* Where a calculation inserted from the menu lands: the first free row of a column down the page's left side, under the lowest calculation already there, so several inserted in a row read as a list and not a pile. `box` is the page's own, A4 portrait by default. */
export function nextCalcPlace(document: string, page: string, box: PageBox = A4_PAGE): XY {
  const blocks = getPageObjects(document, page).filter((object) => object.kind === "calc");
  if (blocks.length === 0) return START;
  const lowest = Math.max(...blocks.map((block) => objectBounds(block).maxY));
  /* A page that is full down its side starts over at the top rather than falling off the paper. */
  return lowest + GAP > box.height - 120 ? START : { x: START.x, y: lowest + GAP };
}

/* Ask the sheet showing `page` to open Insert calculation. True when a sheet took the request. */
export function requestCalc(document: string, page: string): boolean {
  const group = handlers.get(keyOf(document, page));
  if (!group || group.size === 0) return false;
  group.forEach((handler) => handler());
  return true;
}
