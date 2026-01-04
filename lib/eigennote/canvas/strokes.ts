import type { MarkerSettings, PenSettings, ToolSettingsState } from "@/lib/eigennote/ToolSettings";

/* Eigennote's ink as plain data. A stroke is what the frontend's SmoothBrush leaves on the Fabric canvas (one path with a color, width, cap, and dash), kept in page coordinates: the page's own box at 96dpi (794 by 1123 for the A4 portrait default, PageSizes' pageDimensions for the others), so zoom and narrow screens scale the drawing without distorting it. Strokes are immutable; every edit makes a new object, which is what lets history keep plain snapshots. */

/* The A4 portrait page, the default box. */
export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1123;

/* A page's box in page units. Objects keep their units when a page changes size or turns: what then lies past the paper's edge is clipped, never moved or scaled. */
export type PageBox = { width: number; height: number };
export const A4_PAGE: PageBox = { width: PAGE_WIDTH, height: PAGE_HEIGHT };

export type InkPoint = { x: number; y: number; p: number };
export type StrokeKind = "pen" | "marker";

export type Stroke = {
  id: string;
  kind: StrokeKind;
  points: readonly InkPoint[];
  /* The store's hex color; translucency is carried by opacity rather than an alpha suffix. */
  color: string;
  opacity: number;
  /* Width at pressure 0.5 before pressure scaling, in page units. */
  width: number;
  /* Pressure response, 0 (none) to 10. */
  pressure: number;
  cap: "round" | "butt";
  dash: readonly number[] | null;
  locked: boolean;
  group?: string;
  /* Degrees clockwise about the center of the points' bounds; absent when the ink is not turned. */
  rotation?: number;
  /* Accessible name when the stroke is more than ink, like the seeded ellipse. */
  label?: string;
};

export type Brush = Omit<Stroke, "id" | "points" | "locked" | "group" | "label" | "rotation"> & {
  springConstant: number;
  latencyMode: PenSettings["latencyMode"];
  straightLine: MarkerSettings["straightLine"];
};

let strokeCounter = 0;
export const newStrokeId = () => {
  strokeCounter += 1;
  return `ink-${strokeCounter}`;
};

/* The frontend's SmoothBrush does not read Stabilization; here it scales the modeler's spring, and the store's default of 3 gives the frontend's exact constant (0.006). Lower tracks the pen more tightly, higher smooths more. */
export const springForStabilization = (stabilization: number) => 0.006 * Math.pow(1.4, 3 - stabilization);

/* The brush a tool draws with, configured as FabricCanvas configures SmoothBrush. Ballpoint and fountain are identical there; the brush pen is twice as wide at alpha 0x99; dashes are Fabric's [10, 5] and [2, 4]; the marker takes its opacity as alpha, a butt cap for the square tip, and a fixed pressure response of 5. */
export function brushFor(tool: "pen" | "marker", settings: ToolSettingsState): Brush {
  const { pen, marker, strokeColor } = settings;
  if (tool === "marker") {
    return {
      kind: "marker",
      color: strokeColor,
      opacity: Math.round((marker.opacity / 100) * 255) / 255,
      width: marker.thickness,
      pressure: 5,
      cap: marker.tip === "square" ? "butt" : "round",
      dash: null,
      springConstant: springForStabilization(3),
      latencyMode: pen.latencyMode,
      straightLine: marker.straightLine,
    };
  }
  return {
    kind: "pen",
    color: strokeColor,
    opacity: pen.type === "brush" ? 0x99 / 255 : 1,
    width: pen.type === "brush" ? pen.thickness * 2 : pen.thickness,
    pressure: pen.pressureSensitivity,
    cap: "round",
    dash: pen.lineType === "dashed" ? [10, 5] : pen.lineType === "dotted" ? [2, 4] : null,
    springConstant: springForStabilization(pen.stabilization),
    latencyMode: pen.latencyMode,
    straightLine: "never",
  };
}

export function createStroke(brush: Brush, points: readonly InkPoint[], id = newStrokeId()): Stroke {
  return { id, kind: brush.kind, points, color: brush.color, opacity: brush.opacity, width: brush.width, pressure: brush.pressure, cap: brush.cap, dash: brush.dash, locked: false };
}

/* SmoothBrush.applyPressure: sensitivity s narrows the width to (1 - 0.08s) of the base at no pressure and widens it to (1 + 0.05s) at full pressure. */
export function widthAt(stroke: Pick<Stroke, "width" | "pressure">, pressure: number) {
  if (stroke.pressure <= 0) return stroke.width;
  const factor = stroke.pressure / 10;
  const min = stroke.width * (1 - factor * 0.8);
  const max = stroke.width * (1 + factor * 0.5);
  return min + (max - min) * pressure;
}

/* A pointer that does not report pressure sends 0.5, and 0 for a pointer that is not down; both mean no information. */
export const normalizePressure = (reported: number | undefined) => (typeof reported === "number" && reported > 0 && reported < 1 ? reported : 0.5);

/* Samples closer than this in page units add nothing visible and only make outlines noisy. */
const MIN_SPACING = 0.25;
export function appendPoint(points: InkPoint[], point: InkPoint) {
  const last = points[points.length - 1];
  if (last && Math.hypot(point.x - last.x, point.y - last.y) < MIN_SPACING) {
    last.p = point.p;
    return;
  }
  points.push(point);
}

const fmt = (value: number) => String(Math.round(value * 100) / 100);

type XY = { x: number; y: number };

/* Fabric's getSmoothPathFromPoints: a quadratic through each sample ending at the midpoint to the next, so the line passes smoothly between samples instead of joining them with chords. With `move` false the path continues from the current point. */
function smoothThrough(points: readonly XY[], move: boolean): string {
  const first = points[0];
  let d = move ? `M${fmt(first.x)} ${fmt(first.y)}` : "";
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    d += `Q${fmt(a.x)} ${fmt(a.y)} ${fmt((a.x + b.x) / 2)} ${fmt((a.y + b.y) / 2)}`;
  }
  const last = points[points.length - 1];
  return `${d}L${fmt(last.x)} ${fmt(last.y)}`;
}

export type StrokeShape =
  | { mode: "stroke"; d: string; width: number }
  | { mode: "fill"; d: string };

const pressureVaries = (points: readonly InkPoint[]) => {
  const first = points[0].p;
  return points.some((point) => Math.abs(point.p - first) > 0.01);
};

/* How a stroke is painted. A stroke of one width (a mouse, a dashed line, no pressure response) is a stroked centerline, as Fabric stores it. When a stylus reports varying pressure the width follows it point by point, which a single stroke-width cannot express, so the stroke becomes a filled outline; the pressure formula is SmoothBrush's. */
export function strokeShape(stroke: Stroke): StrokeShape {
  const points = stroke.points;
  if (points.length === 0) return { mode: "stroke", d: "", width: 0 };
  if (points.length === 1) {
    const only = points[0];
    return { mode: "stroke", d: `M${fmt(only.x)} ${fmt(only.y)}l0.01 0`, width: widthAt(stroke, only.p) };
  }
  if (stroke.pressure > 0 && !stroke.dash && pressureVaries(points)) return { mode: "fill", d: outlinePath(stroke) };
  const mean = points.reduce((sum, point) => sum + point.p, 0) / points.length;
  return { mode: "stroke", d: smoothThrough(points, true), width: widthAt(stroke, mean) };
}

const shapeCache = new WeakMap<Stroke, StrokeShape>();
export function cachedShape(stroke: Stroke) {
  let shape = shapeCache.get(stroke);
  if (!shape) {
    shape = strokeShape(stroke);
    shapeCache.set(stroke, shape);
  }
  return shape;
}

/* The outline of a variable-width stroke: offset each sample along its normal by half its width on both sides, run down one side, cap the end, run back up the other, and cap the start. Round caps are semicircles; the square marker tip is a butt end. */
function outlinePath(stroke: Stroke): string {
  const points = stroke.points;
  const left: XY[] = [];
  const right: XY[] = [];
  const last = points.length - 1;
  for (let i = 0; i <= last; i++) {
    const before = points[Math.max(0, i - 1)];
    const after = points[Math.min(last, i + 1)];
    let tx = after.x - before.x;
    let ty = after.y - before.y;
    const length = Math.hypot(tx, ty) || 1;
    tx /= length;
    ty /= length;
    const r = widthAt(stroke, points[i].p) / 2;
    left.push({ x: points[i].x - ty * r, y: points[i].y + tx * r });
    right.push({ x: points[i].x + ty * r, y: points[i].y - tx * r });
  }
  const endRadius = fmt(widthAt(stroke, points[last].p) / 2);
  const startRadius = fmt(widthAt(stroke, points[0].p) / 2);
  const endCap = stroke.cap === "round" ? `A${endRadius} ${endRadius} 0 0 0 ` : "L";
  const startCap = stroke.cap === "round" ? `A${startRadius} ${startRadius} 0 0 0 ` : "L";
  const back = [...right].reverse();
  return `${smoothThrough(left, true)}${endCap}${fmt(back[0].x)} ${fmt(back[0].y)}${smoothThrough(back, false)}${startCap}${fmt(left[0].x)} ${fmt(left[0].y)}Z`;
}

export type Box = { minX: number; minY: number; maxX: number; maxY: number };

/* The widest the stroke can be at any sample, for hit tests and bounds. */
export function maxHalfWidth(stroke: Stroke) {
  if (stroke.pressure <= 0) return stroke.width / 2;
  return Math.max(...stroke.points.map((point) => widthAt(stroke, point.p))) / 2;
}

const boundsCache = new WeakMap<Stroke, Box>();
/* The painted extent: the samples padded by the widest half-width. */
export function strokeBounds(stroke: Stroke): Box {
  const cached = boundsCache.get(stroke);
  if (cached) return cached;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of stroke.points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  const pad = maxHalfWidth(stroke);
  const box = { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
  boundsCache.set(stroke, box);
  return box;
}

export function translateStroke(stroke: Stroke, dx: number, dy: number): Stroke {
  return { ...stroke, points: stroke.points.map((point) => ({ x: point.x + dx, y: point.y + dy, p: point.p })) };
}

/* Mirror across the vertical (horizontal flip) or horizontal (vertical flip) line through `center`. */
export function flipStroke(stroke: Stroke, axis: "horizontal" | "vertical", center: XY): Stroke {
  return {
    ...stroke,
    points: stroke.points.map((point) => (axis === "horizontal" ? { x: 2 * center.x - point.x, y: point.y, p: point.p } : { x: point.x, y: 2 * center.y - point.y, p: point.p })),
  };
}

/* Insert samples so no two neighbors are farther apart than `spacing`, keeping pressure interpolated; partial erasing cuts at samples, so it needs them close together. */
export function densify(points: readonly InkPoint[], spacing: number): InkPoint[] {
  const out: InkPoint[] = [];
  points.forEach((point, index) => {
    const previous = points[index - 1];
    if (previous) {
      const distance = Math.hypot(point.x - previous.x, point.y - previous.y);
      const steps = Math.floor(distance / spacing);
      for (let step = 1; step < steps; step++) {
        const t = step / steps;
        out.push({ x: previous.x + (point.x - previous.x) * t, y: previous.y + (point.y - previous.y) * t, p: previous.p + (point.p - previous.p) * t });
      }
    }
    out.push(point);
  });
  return out;
}

/* The seeded ellipse on the first page of the sample note, drawn as a pen stroke in the palette's blue where the first port's sample ellipse sat. */
export function sampleEllipse(): Stroke {
  const points: InkPoint[] = [];
  const count = 120;
  for (let i = 0; i <= count + 4; i++) {
    const angle = -Math.PI / 2 + (i / count) * Math.PI * 2;
    points.push({ x: Math.round((345 + 131 * Math.cos(angle)) * 100) / 100, y: Math.round((213 + 67 * Math.sin(angle)) * 100) / 100, p: 0.5 });
  }
  return { id: "sample-ellipse", kind: "pen", points, color: "#3b82f6", opacity: 1, width: 3, pressure: 5, cap: "round", dash: null, locked: false, label: "Ellipse" };
}
