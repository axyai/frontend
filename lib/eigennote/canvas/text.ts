import type { Box } from "@/lib/eigennote/canvas/strokes";
import type { TextSettings } from "@/lib/eigennote/ToolSettings";

/* Eigennote's text boxes (frontend hooks/canvas/useTextTool.ts, a Fabric IText) as plain data: placed with its top left corner at the click, in Inter at the Text tool's size, weight, slant, underline, and alignment of the moment, growing with what is typed and never wrapping. The size it lays out to is measured when an edit ends and stored in page units, so bounds, picking, the lasso, and the selection outline need no layout. Where the product slips this follows what its comments say: it fills text with the pen's stroke color and ignores Text color, keeps a box left empty, and, because the text tool makes every object inert, can neither select nor double-click to edit an existing box; here the box takes Text color, an empty box is discarded, and a click selects a box and a double click edits it. */

type XY = { x: number; y: number };
export type TextAlign = TextSettings["alignment"];

export type TextObject = {
  id: string;
  kind: "text";
  /* The top left corner of the box, in page units. */
  x: number;
  y: number;
  text: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: TextAlign;
  color: string;
  /* The laid-out size in page units, measured when the edit ended. */
  width: number;
  height: number;
  /* Degrees clockwise about the center of the box; absent when the box is not turned. */
  rotation?: number;
  locked: boolean;
  group?: string;
  label?: string;
};

/* Fabric's IText line height. */
export const TEXT_LINE_HEIGHT = 1.16;

let textCounter = 0;
export const newTextId = () => {
  textCounter += 1;
  return `text-${textCounter}`;
};

/* A fresh, empty box at the press with the Text tool's settings; one line tall until it is measured. */
export function createText(settings: TextSettings, at: XY): TextObject {
  return {
    id: newTextId(),
    kind: "text",
    x: at.x,
    y: at.y,
    text: "",
    fontSize: settings.fontSize,
    bold: settings.bold,
    italic: settings.italic,
    underline: settings.underline,
    align: settings.alignment,
    color: settings.color,
    width: 1,
    height: settings.fontSize * TEXT_LINE_HEIGHT,
    locked: false,
  };
}

/* Only whitespace counts as empty, as a box of spaces would be invisible and unpickable. */
export const isBlankText = (text: string) => text.trim().length === 0;

export const textBounds = (text: TextObject): Box => ({ minX: text.x, minY: text.y, maxX: text.x + text.width, maxY: text.y + text.height });

export const translateText = (text: TextObject, dx: number, dy: number): TextObject => ({ ...text, x: text.x + dx, y: text.y + dy });

/* Text never mirrors its glyphs; a flip of a mixed selection moves the box to its mirrored place. */
export function flipText(text: TextObject, axis: "horizontal" | "vertical", center: XY): TextObject {
  if (axis === "horizontal") return { ...text, x: 2 * center.x - text.x - text.width };
  return { ...text, y: 2 * center.y - text.y - text.height };
}

/* A short accessible name: the first line, clipped. */
export function textName(text: TextObject) {
  const line = text.text.trim().split("\n")[0] ?? "";
  return line.length > 40 ? `${line.slice(0, 40)}...` : line;
}
