"use client";

import { useSyncExternalStore } from "react";
import type { PageDefaultSize } from "@/lib/eigennote/PageSizes";

/* Eigennote's toolStore, ported as module memory: the active canvas tool, the stroke color the pen and marker share, and one settings record per tool with the defaults the frontend ships. Settings survive navigation within the session and reset on reload; nothing is persisted or sent anywhere. */

export type ToolType =
  | "pen"
  | "marker"
  | "eraser"
  | "lasso"
  | "shapes"
  | "text"
  | "table"
  | "images"
  | "laser"
  | "ruler"
  | "latex"
  | "hand"
  | "comment";

export type LineType = "full" | "dashed" | "dotted";
export type LineCap = "nothing" | "arrow" | "filled-triangle" | "circle" | "square";

export type ShapeId =
  | "rectangle"
  | "circle"
  | "triangle"
  | "line"
  | "diamond"
  | "star"
  | "arrow"
  | "parallelogram"
  | "trapezoid"
  | "ngon"
  | "bezier"
  | "sine"
  | "cosine"
  | "parabola"
  | "cubic"
  | "axes"
  | "braces"
  | "bubble"
  | "cube"
  | "sphere"
  | "cone"
  | "cylinder";

export type PenSettings = {
  type: "ballpoint" | "fountain" | "brush";
  lineType: LineType;
  thickness: number;
  pressureSensitivity: number;
  stabilization: number;
  latencyMode: "standard" | "fast";
};
export type MarkerSettings = {
  thickness: number;
  opacity: number;
  tip: "round" | "square";
  straightLine: "hold" | "always" | "never";
};
export type EraserSettings = {
  size: number;
  entireObject: boolean;
  eraseType: "pen" | "marker" | "shapes" | "text" | "images" | "tables";
  eraseLocked: boolean;
  switchAfter: boolean;
};
export type ShapesSettings = {
  activeShape: ShapeId;
  lineType: LineType;
  strokeWidth: number;
  strokeColor: string;
  fillColor: string;
  startCap: LineCap;
  endCap: LineCap;
  vertexCount: number;
  show3dLines: boolean;
  /* How a line or an arrow runs between its ends: straight, or as an elbow of upright segments (the kit's, beyond the port, lib/eigennote/canvas/connectors.ts). */
  connector: "straight" | "elbow";
};
export type TextSettings = {
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  alignment: "left" | "center" | "right";
  color: string;
};
/* `snapObjects` and `snapRuling` are the kit's (lib/eigennote/canvas/snapping.ts), beyond the port: a move or a resize snaps to other objects, and a move's top left to the page's ruling. */
export type LassoSettings = {
  type: "freeform" | "rectangle";
  selectLocked: boolean;
  fullSelectionOnly: boolean;
  snapObjects: boolean;
  snapRuling: boolean;
};
export type TableSettings = {
  columnHeader: boolean;
  rowHeader: boolean;
  columnCount: number;
  rowCount: number;
  strokeWidth: number;
  strokeColor: string;
  fillColor: string;
};
export type LatexSettings = { fontSize: number; color: string; displayMode: boolean };
/* Notewise's pointer tool: Dot follows the pointer; Line draws a trail whose tail fades `lineFade` ms after it was drawn; Delay draws a stroke that holds, then fades `delayFade` ms after the pointer lifts. `size` is the dot's diameter, in page units. */
export type LaserSettings = { type: "dot" | "line" | "delay"; size: number; color: string; lineFade: number; delayFade: number };
/* The ruler instrument: which one lies on the page, the triangle's angles, the protractor's span, whether its size is fixed, and whether drawing snaps to its edge. The unit system is the account's, in lib/eigennote/Measure.ts, not a tool setting. */
export type RulerSettings = {
  type: "straight" | "triangle" | "protractor";
  triangle: "45" | "30-60" | "60-30";
  protractor: "180" | "360";
  fixSize: boolean;
  snap: boolean;
};
/* The Comment tool (a proposal: the product has no comments): whether resolved threads keep their pins on the page. */
export type CommentSettings = { showResolved: boolean };
/* The product's settings offer six sizes (SettingsPanel.tsx); its store's type also names A6 and A7, which no page can be, so they are left out. PageSizes' pageSizeIdOf and pageDefaultOf convert to and from the page ids. */
export type PageDefaults = {
  pageSize: PageDefaultSize;
  orientation: "portrait" | "landscape";
  backgroundType: "plain" | "grid" | "lined" | "dots" | "graph";
};

export type ToolSettingsState = {
  activeTool: ToolType;
  /* The tool before the current one, which the eraser's Switch tool after returns to. */
  previousTool: ToolType | null;
  strokeColor: string;
  pen: PenSettings;
  marker: MarkerSettings;
  eraser: EraserSettings;
  shapes: ShapesSettings;
  text: TextSettings;
  lasso: LassoSettings;
  table: TableSettings;
  latex: LatexSettings;
  laser: LaserSettings;
  ruler: RulerSettings;
  comment: CommentSettings;
  defaults: PageDefaults;
};

/* The tools that carry a settings record; hand and images have none. */
export type SettingsTool = Exclude<ToolType, "hand" | "images">;

export const TRANSPARENT_FILL = "transparent";

export const initialToolSettings: ToolSettingsState = {
  activeTool: "pen",
  previousTool: null,
  strokeColor: "#000000",
  pen: { type: "ballpoint", lineType: "full", thickness: 3, pressureSensitivity: 5, stabilization: 3, latencyMode: "standard" },
  marker: { thickness: 20, opacity: 50, tip: "round", straightLine: "never" },
  eraser: { size: 5, entireObject: true, eraseType: "pen", eraseLocked: false, switchAfter: false },
  shapes: {
    activeShape: "rectangle",
    lineType: "full",
    strokeWidth: 2,
    strokeColor: "#000000",
    fillColor: TRANSPARENT_FILL,
    startCap: "nothing",
    endCap: "nothing",
    vertexCount: 6,
    show3dLines: true,
    connector: "straight",
  },
  text: { fontSize: 16, bold: false, italic: false, underline: false, alignment: "left", color: "#000000" },
  lasso: { type: "freeform", selectLocked: false, fullSelectionOnly: false, snapObjects: true, snapRuling: false },
  table: { columnHeader: false, rowHeader: false, columnCount: 3, rowCount: 3, strokeWidth: 1, strokeColor: "#000000", fillColor: TRANSPARENT_FILL },
  latex: { fontSize: 20, color: "#000000", displayMode: true },
  laser: { type: "dot", size: 16, color: "#ef4444", lineFade: 800, delayFade: 3000 },
  ruler: { type: "straight", triangle: "45", protractor: "180", fixSize: false, snap: true },
  comment: { showResolved: false },
  defaults: { pageSize: "A4", orientation: "portrait", backgroundType: "grid" },
};

let state = initialToolSettings;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const update = (next: Partial<ToolSettingsState>) => {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
};

export function useToolSettings() {
  return useSyncExternalStore(subscribe, () => state, () => initialToolSettings);
}

export const getToolSettings = () => state;

export function setActiveTool(tool: ToolType) {
  if (state.activeTool !== tool) update({ activeTool: tool, previousTool: state.activeTool });
}

export function setStrokeColor(color: string) {
  update({ strokeColor: color });
}

/* Patch one tool's record. */
export function updateTool<T extends SettingsTool>(tool: T, patch: Partial<ToolSettingsState[T]>) {
  update({ [tool]: { ...state[tool], ...patch } } as Partial<ToolSettingsState>);
}

/* Set one field by name; components use this so a value's key never appears as an object property in TSX. */
export function setToolField<T extends SettingsTool, K extends keyof ToolSettingsState[T]>(tool: T, field: K, value: ToolSettingsState[T][K]) {
  update({ [tool]: { ...state[tool], [field]: value } } as Partial<ToolSettingsState>);
}

export function updatePageDefaults(patch: Partial<PageDefaults>) {
  update({ defaults: { ...state.defaults, ...patch } });
}

export function resetToolSettings() {
  update(initialToolSettings);
}

/* The toolbar's order and labels. Icons live with the toolbar component; this module stays free of React. */
export const tools: readonly { id: ToolType; label: string }[] = [
  { id: "lasso", label: "Select" },
  { id: "pen", label: "Pen" },
  { id: "marker", label: "Marker" },
  { id: "eraser", label: "Eraser" },
  { id: "shapes", label: "Shapes" },
  { id: "text", label: "Text" },
  { id: "latex", label: "LaTeX" },
  { id: "table", label: "Table" },
  { id: "images", label: "Images" },
  { id: "laser", label: "Laser" },
  { id: "ruler", label: "Ruler" },
  { id: "hand", label: "Hand" },
  /* Offered only by a Board whose host passes comments (toolbar/BoardToolbar's `commenting`). */
  { id: "comment", label: "Comment" },
];

export const toolLabel = (tool: ToolType) => tools.find((entry) => entry.id === tool)?.label ?? tool;

export const shapeOptions: readonly { id: ShapeId; name: string }[] = [
  { id: "rectangle", name: "Rectangle" },
  { id: "circle", name: "Circle" },
  { id: "triangle", name: "Triangle" },
  { id: "line", name: "Line" },
  { id: "diamond", name: "Diamond" },
  { id: "star", name: "Star" },
  { id: "arrow", name: "Arrow" },
  { id: "parallelogram", name: "Parallelogram" },
  { id: "trapezoid", name: "Trapezoid" },
  { id: "ngon", name: "N-gon" },
  { id: "bezier", name: "Bézier Curve" },
  { id: "sine", name: "Sine Wave" },
  { id: "cosine", name: "Cosine Wave" },
  { id: "parabola", name: "Parabola (x²)" },
  { id: "cubic", name: "Cubic (x³)" },
  { id: "axes", name: "Axes" },
  { id: "braces", name: "Curly Brace" },
  { id: "bubble", name: "Speech Bubble" },
  { id: "cube", name: "Cube" },
  { id: "sphere", name: "Sphere" },
  { id: "cone", name: "Cone" },
  { id: "cylinder", name: "Cylinder" },
];

/* Shapes drawn with back lines, which the Back lines switch hides. */
export const solidShapes: readonly ShapeId[] = ["cube", "sphere", "cone", "cylinder"];

/* Eigennote's quick palette; the quick-settings rows show the first five, the popover pickers all ten. */
export const QUICK_COLORS = [
  "#000000",
  "#ffffff",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#6b7280",
] as const;
const quickColorNames = ["Black", "White", "Red", "Orange", "Yellow", "Green", "Blue", "Purple", "Pink", "Gray"];
export const quickColorOptions = QUICK_COLORS.map((hex, index) => ({ id: hex, name: quickColorNames[index], value: hex }));

/* Keyboard shortcuts in the neutral notation of @razzui/ui/lib/keys. LaTeX and Calculate have none; Space held down is a temporary Hand. */
export const toolShortcuts: Partial<Record<ToolType, string[]>> = {
  pen: ["1", "P"],
  marker: ["2", "M"],
  eraser: ["3", "E"],
  lasso: ["4", "L"],
  shapes: ["5", "S"],
  text: ["6", "T"],
  table: ["7"],
  images: ["8", "I"],
  laser: ["9"],
  ruler: ["0", "R"],
  hand: ["H", "Space"],
  comment: ["C"],
};

/* Which tool a key selects, for hosts that bind the shortcuts. */
export function toolForKey(key: string): ToolType | undefined {
  const upper = key.length === 1 ? key.toUpperCase() : key;
  return (Object.keys(toolShortcuts) as ToolType[]).find((tool) => toolShortcuts[tool]?.includes(upper));
}
