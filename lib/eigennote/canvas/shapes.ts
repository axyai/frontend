import type { Box } from "@/lib/eigennote/canvas/strokes";
import { TRANSPARENT_FILL, type LineCap, type ShapeId, type ToolSettingsState } from "@/lib/eigennote/ToolSettings";

/* Eigennote's shapes (frontend lib/canvas/shapes.ts and the switch in hooks/canvas/useShapeDrawing.ts) as plain data. A shape keeps what made it, the drag's two ends in page units and the tool settings of the moment, and its geometry is regenerated from those: polylines sampled from the product's formulas, cached per object, which both painting and hit testing read. Where the product's paths slip (the circle centered on the press at half the drag, the axes' x head 8px short of its line, the brace's lower half swinging out of its box, the speech bubble spilling left of its box and ruling across its tail, the solids' dashed back arcs on the near side) this draws what its comments say it meant. The product lists start and end caps and never draws them; here they end every open shape. Shift constrains the drag, which the product does not do. Connectors are a deviation beyond the port: a line or an arrow may bind either end to a box, a block, a table, or an image (`startBinding`, `endBinding`, after tldraw's normalized anchor), run straight or as an elbow through `waypoints`, and carry a `caption` at its middle; lib/eigennote/canvas/connectors.ts keeps them on their targets, and every field is optional, so a page saved before them loads as it was. */

export type XY = { x: number; y: number };

/* One bound end of a connector: the target's id, a point in fractions of the target's own unturned box, and whether the end aims at that point (precise) or at the target's center. */
export type ConnectorBinding = { id: string; anchor: XY; precise: boolean };
export type ConnectorRoute = "straight" | "elbow";
/* A caption's type size and the box it laid out to, measured when its edit ended, in page units. */
export type CaptionSize = { width: number; height: number; fontSize: number };

export type ShapeObject = {
  id: string;
  kind: "shape";
  shape: ShapeId;
  /* Where the drag began and ended; box shapes fill the box between them, lines and curves run from one to the other. */
  start: XY;
  end: XY;
  color: string;
  fill: string;
  width: number;
  dash: readonly number[] | null;
  startCap: LineCap;
  endCap: LineCap;
  sides: number;
  backLines: boolean;
  /* Mirrored within its own box by the selection toolbar's flips. */
  flipX: boolean;
  flipY: boolean;
  /* Degrees clockwise about the center of the painted bounds; absent when the shape is not turned. */
  rotation?: number;
  locked: boolean;
  group?: string;
  label?: string;
  /* Connectors only (a line or an arrow): the bound ends, the route (straight when absent), the elbow's corners between its ends (computed, never edited by hand), and the caption at the middle with its measured size. `label` stays the accessible name; `caption` is what the page shows. */
  startBinding?: ConnectorBinding;
  endBinding?: ConnectorBinding;
  route?: ConnectorRoute;
  waypoints?: readonly XY[];
  caption?: string;
  captionSize?: CaptionSize;
};

/* How a part is painted: an outline in the shape's stroke, the same filled with the fill color, a solid head in the stroke color, an open cap that never takes the dash, or a back line dashed [6, 4] that the Back lines switch hides. */
export type ShapePaint = "outline" | "filled" | "head" | "cap" | "back";
export type ShapePart = { points: readonly XY[]; closed: boolean; paint: ShapePaint };

let shapeCounter = 0;
export const newShapeId = () => {
  shapeCounter += 1;
  return `shape-${shapeCounter}`;
};

/* getStrokeDash: Fabric's dashes for the line types. */
export const strokeDash = (lineType: string): number[] | null => (lineType === "dashed" ? [10, 5] : lineType === "dotted" ? [2, 4] : null);

const BACK_DASH = [6, 4] as const;
export const backDash: readonly number[] = BACK_DASH;

/* Shapes drawn from one end of the drag to the other rather than inside its box; Shift snaps them to 45 degrees. */
const directed: readonly ShapeId[] = ["line", "arrow", "bezier"];
/* Shapes Fabric picks anywhere inside their box; the rest are picked near their line. */
const picksByBox: readonly ShapeId[] = ["rectangle", "circle", "triangle", "diamond", "star", "parallelogram", "trapezoid", "ngon", "axes", "bubble", "cube", "sphere", "cone", "cylinder"];

export const picksInsideBox = (shape: ShapeObject) => picksByBox.includes(shape.shape);

/* Only lines and arrows are connectors; the Bézier and the curves are not. */
export const isConnectorShape = (shape: ShapeObject) => shape.shape === "line" || shape.shape === "arrow";

/* Shift: directed shapes snap to the nearest 45 degrees, box shapes to a square toward the pointer. */
export function constrainEnd(shape: ShapeId, start: XY, end: XY): XY {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (directed.includes(shape)) {
    const step = Math.PI / 4;
    const angle = Math.round(Math.atan2(dy, dx) / step) * step;
    const length = Math.hypot(dx, dy);
    return { x: start.x + Math.cos(angle) * length, y: start.y + Math.sin(angle) * length };
  }
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return { x: start.x + (dx < 0 ? -side : side), y: start.y + (dy < 0 ? -side : side) };
}

/* A shape from the Shapes tool's settings, as useShapeDrawing styles its preview: the shape's own stroke color, falling back to the shared one, and its fill. */
export function createShape(settings: ToolSettingsState, start: XY, end: XY, id = newShapeId()): ShapeObject {
  const { shapes } = settings;
  return {
    id,
    kind: "shape",
    shape: shapes.activeShape,
    start,
    end,
    color: shapes.strokeColor || settings.strokeColor,
    fill: shapes.fillColor || TRANSPARENT_FILL,
    width: shapes.strokeWidth,
    dash: strokeDash(shapes.lineType),
    startCap: shapes.startCap,
    endCap: shapes.endCap,
    sides: shapes.vertexCount,
    backLines: shapes.show3dLines,
    flipX: false,
    flipY: false,
    locked: false,
    /* A line or an arrow drawn while the Route setting is Elbow runs as an elbow; its corners are worked out when it lands. */
    ...(shapes.connector === "elbow" && (shapes.activeShape === "line" || shapes.activeShape === "arrow") ? { route: "elbow" as const } : {}),
  };
}

// Sampling

function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = 48): XY[] {
  const points: XY[] = [];
  for (let i = 0; i <= steps; i++) {
    const angle = from + ((to - from) * i) / steps;
    points.push({ x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) });
  }
  return points;
}

function quadratic(a: XY, control: XY, b: XY, steps = 24): XY[] {
  const points: XY[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    points.push({ x: u * u * a.x + 2 * u * t * control.x + t * t * b.x, y: u * u * a.y + 2 * u * t * control.y + t * t * b.y });
  }
  return points;
}

/* mathCurvePath: fn maps t in [0, 1] to roughly [-1, 1] across the box, zero on its middle line. */
function mathCurve(fn: (t: number) => number, x: number, y: number, w: number, h: number, steps = 200): XY[] {
  const points: XY[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push({ x: x + t * w, y: y + h / 2 - fn(t) * (h / 2) });
  }
  return points;
}

/* getStarPoints and getNgonPoints: vertices on circles, the first at the top. */
function star(cx: number, cy: number, outer: number, inner: number, count = 5): XY[] {
  const step = Math.PI / count;
  return Array.from({ length: count * 2 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + i * step;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  });
}
function ngon(cx: number, cy: number, radius: number, count: number): XY[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
  });
}

// Caps

/* The product's arrowhead size, which every cap here shares. */
const headSize = (width: number) => Math.max(10, width * 4);

/* The direction the line leaves its last point, read from far enough back that a curve's last tiny step does not tip it. */
function tangent(points: readonly XY[], reach: number): XY {
  const tip = points[points.length - 1];
  for (let i = points.length - 2; i >= 0; i--) {
    const dx = tip.x - points[i].x;
    const dy = tip.y - points[i].y;
    const length = Math.hypot(dx, dy);
    if (length >= reach || i === 0) return length === 0 ? { x: 1, y: 0 } : { x: dx / length, y: dy / length };
  }
  return { x: 1, y: 0 };
}

/* Shorten a polyline at its end by `distance`, so a solid head covers the line's butt end rather than the line poking through its tip. */
function trimEnd(points: readonly XY[], distance: number): XY[] {
  const out = [...points];
  let left = distance;
  while (out.length > 1 && left > 0) {
    const tip = out[out.length - 1];
    const before = out[out.length - 2];
    const length = Math.hypot(tip.x - before.x, tip.y - before.y);
    if (length > left) {
      const t = (length - left) / length;
      out[out.length - 1] = { x: before.x + (tip.x - before.x) * t, y: before.y + (tip.y - before.y) * t };
      return out;
    }
    left -= length;
    out.pop();
  }
  return out;
}

function capAt(tip: XY, direction: XY, cap: LineCap, width: number): ShapePart | null {
  const size = headSize(width);
  const normal = { x: -direction.y, y: direction.x };
  const back = { x: tip.x - direction.x * size, y: tip.y - direction.y * size };
  const side = (from: XY, sign: number, spread: number) => ({ x: from.x + normal.x * spread * sign, y: from.y + normal.y * spread * sign });
  switch (cap) {
    case "arrow":
      return { points: [side(back, 1, size / 2), tip, side(back, -1, size / 2)], closed: false, paint: "cap" };
    case "filled-triangle":
      return { points: [tip, side(back, 1, size / 2), side(back, -1, size / 2)], closed: true, paint: "head" };
    case "circle":
      return { points: arc(tip.x, tip.y, size / 3, size / 3, 0, Math.PI * 2, 24).slice(0, -1), closed: true, paint: "head" };
    case "square": {
      const half = size / 4;
      const corner = (along: number, across: number) => ({ x: tip.x + direction.x * along + normal.x * across, y: tip.y + direction.y * along + normal.y * across });
      return { points: [corner(half, half), corner(half, -half), corner(-half, -half), corner(-half, half)], closed: true, paint: "head" };
    }
    default:
      return null;
  }
}

/* An open line with its caps; a solid triangle trims the line under it. */
function withCaps(points: readonly XY[], startCap: LineCap, endCap: LineCap, width: number): ShapePart[] {
  const size = headSize(width);
  let line = [...points];
  const heads: ShapePart[] = [];
  const ends: [LineCap, readonly XY[]][] = [
    [endCap, points],
    [startCap, [...points].reverse()],
  ];
  ends.forEach(([cap, run], index) => {
    const part = capAt(run[run.length - 1], tangent(run, size / 2), cap, width);
    if (!part) return;
    heads.push(part);
    if (cap === "filled-triangle") line = index === 0 ? trimEnd(line, size / 2) : trimEnd([...line].reverse(), size / 2).reverse();
  });
  return [{ points: line, closed: false, paint: "outline" }, ...heads];
}

// Geometry

/* A line's or an arrow's run from its start to its end, through the elbow's corners when it has them. */
const routeOf = (shape: ShapeObject): XY[] => (shape.route === "elbow" && shape.waypoints?.length ? [shape.start, ...shape.waypoints, shape.end] : [shape.start, shape.end]);

function build(shape: ShapeObject): ShapePart[] {
  const { start: a, end: b } = shape;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const w = Math.abs(b.x - a.x);
  const h = Math.abs(b.y - a.y);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const filled = (points: XY[]): ShapePart => ({ points, closed: true, paint: "filled" });
  const outline = (points: XY[], closed = false): ShapePart => ({ points, closed, paint: "outline" });
  /* The solids' parts: back parts are dashed, and left out entirely when Back lines is off. */
  const solid = (parts: { points: XY[]; back?: boolean; closed?: boolean }[]): ShapePart[] =>
    parts.filter((part) => !part.back || shape.backLines).map((part) => ({ points: part.points, closed: part.closed ?? false, paint: part.back ? "back" : "outline" }));
  const line = (p: XY, q: XY) => [p, q];

  switch (shape.shape) {
    case "rectangle":
      return [filled([{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }])];
    case "circle":
      return [filled(arc(cx, cy, w / 2, h / 2, 0, Math.PI * 2, 96).slice(0, -1))];
    case "triangle":
      /* Fabric's Triangle: the apex at the top middle. */
      return [filled([{ x: cx, y }, { x: x + w, y: y + h }, { x, y: y + h }])];
    case "line":
      return withCaps(routeOf(shape), shape.startCap, shape.endCap, shape.width);
    case "arrow":
      /* The arrow is a line whose end, unless a cap says otherwise, is the product's solid head. */
      return withCaps(routeOf(shape), shape.startCap, shape.endCap === "nothing" ? "filled-triangle" : shape.endCap, shape.width);
    case "diamond":
      return [filled([{ x: cx, y }, { x: x + w, y: cy }, { x: cx, y: y + h }, { x, y: cy }])];
    case "star": {
      const outer = Math.min(w, h) / 2;
      return [filled(star(cx, cy, outer, outer * 0.4))];
    }
    case "parallelogram": {
      const offset = w * 0.25;
      return [filled([{ x: x + offset, y }, { x: x + w, y }, { x: x + w - offset, y: y + h }, { x, y: y + h }])];
    }
    case "trapezoid": {
      const inset = (w * (1 - 0.6)) / 2;
      return [filled([{ x: x + inset, y }, { x: x + w - inset, y }, { x: x + w, y: y + h }, { x, y: y + h }])];
    }
    case "ngon":
      return [filled(ngon(cx, cy, Math.min(w, h) / 2, Math.max(3, Math.round(shape.sides))))];
    case "bezier": {
      /* A quadratic arc whose control point stands off the drag's middle, perpendicular to it, by 30% of its length. */
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy) || 1;
      const offset = length * 0.3;
      const control = { x: (a.x + b.x) / 2 + (-dy / length) * offset, y: (a.y + b.y) / 2 + (dx / length) * offset };
      return withCaps(quadratic(a, control, b, 48), shape.startCap, shape.endCap, shape.width);
    }
    case "sine":
      return withCaps(mathCurve((t) => Math.sin(t * Math.PI * 4), x, y, w, h), shape.startCap, shape.endCap, shape.width);
    case "cosine":
      return withCaps(mathCurve((t) => Math.cos(t * Math.PI * 4), x, y, w, h), shape.startCap, shape.endCap, shape.width);
    case "parabola":
      return withCaps(mathCurve((t) => (2 * t - 1) ** 2, x, y, w, h), shape.startCap, shape.endCap, shape.width);
    case "cubic":
      return withCaps(mathCurve((t) => (2 * t - 1) ** 3, x, y, w, h), shape.startCap, shape.endCap, shape.width);
    case "axes": {
      const size = 8;
      const origin = { x, y: y + h };
      return [
        outline(line(origin, { x: x + w, y: y + h })),
        outline(line(origin, { x, y })),
        { points: [{ x: x + w, y: y + h }, { x: x + w - size, y: y + h - size / 2 }, { x: x + w - size, y: y + h + size / 2 }], closed: true, paint: "head" },
        { points: [{ x, y }, { x: x - size / 2, y: y + size }, { x: x + size / 2, y: y + size }], closed: true, paint: "head" },
      ];
    }
    case "braces": {
      /* The product's upper half (M, Q, T; a T reflects the previous control point through the current point) and, where its second Q and T swing out past the box, that half mirrored. */
      const curve = Math.min(w, 20);
      const p0 = { x: x + w, y };
      const c1 = { x: x + w - curve, y };
      const p1 = { x: x + w - curve, y: y + h * 0.25 };
      const p2 = { x, y: cy };
      const p3 = { x: x + w - curve, y: y + h * 0.75 };
      const p4 = { x: x + w, y: y + h };
      const reflect = (control: XY, through: XY) => ({ x: 2 * through.x - control.x, y: 2 * through.y - control.y });
      const points = [...quadratic(p0, c1, p1, 16), ...quadratic(p1, reflect(c1, p1), p2, 16).slice(1), ...quadratic(p2, reflect(c1, p1), p3, 16).slice(1), ...quadratic(p3, { x: x + w - curve, y: y + h }, p4, 16).slice(1)];
      return [outline(points)];
    }
    case "bubble": {
      const r = Math.min(15, w * 0.1, h * 0.1);
      const tail = Math.min(20, h * 0.2);
      const body = y + h - tail;
      const corner = (ccx: number, ccy: number, from: number) => arc(ccx, ccy, r, r, from, from + Math.PI / 2, 8);
      return [
        filled([
          ...corner(x + w - r, y + r, -Math.PI / 2),
          ...corner(x + w - r, body - r, 0),
          { x: x + w * 0.6, y: body },
          { x: x + w * 0.4, y: y + h },
          { x: x + w * 0.5, y: body },
          ...corner(x + r, body - r, Math.PI / 2),
          ...corner(x + r, y + r, Math.PI),
        ]),
      ];
    }
    case "cube": {
      const d = Math.min(w, h) * 0.3;
      const A = { x, y: y + d };
      const B = { x: x + w - d, y: y + d };
      const C = { x: x + w - d, y: y + h };
      const D = { x, y: y + h };
      const E = { x: x + d, y };
      const F = { x: x + w, y };
      const G = { x: x + w, y: y + h - d };
      const H = { x: x + d, y: y + h - d };
      return solid([
        { points: [A, B, C, D], closed: true },
        { points: line(A, E) },
        { points: line(B, F) },
        { points: line(C, G) },
        { points: [E, F, G] },
        { points: line(D, H), back: true },
        { points: line(G, H), back: true },
        { points: line(H, E), back: true },
      ]);
    }
    case "sphere": {
      const rx = w / 2;
      const ry = h / 2;
      return solid([
        { points: arc(cx, cy, rx, ry, 0, Math.PI * 2, 96).slice(0, -1), closed: true },
        { points: arc(cx, cy, rx, ry * 0.25, 0, Math.PI) },
        { points: arc(cx, cy, rx, ry * 0.25, Math.PI, Math.PI * 2), back: true },
        { points: arc(cx, cy, rx * 0.25, ry, Math.PI / 2, Math.PI * 1.5) },
        { points: arc(cx, cy, rx * 0.25, ry, -Math.PI / 2, Math.PI / 2), back: true },
      ]);
    }
    case "cone": {
      const baseRy = h * 0.12;
      const baseCy = y + h - baseRy;
      const apex = { x: cx, y };
      return solid([
        { points: line(apex, { x, y: baseCy }) },
        { points: line(apex, { x: x + w, y: baseCy }) },
        { points: arc(cx, baseCy, w / 2, baseRy, 0, Math.PI) },
        { points: arc(cx, baseCy, w / 2, baseRy, Math.PI, Math.PI * 2), back: true },
      ]);
    }
    case "cylinder": {
      const ery = h * 0.12;
      const top = y + ery;
      const bottom = y + h - ery;
      return solid([
        { points: line({ x, y: top }, { x, y: bottom }) },
        { points: line({ x: x + w, y: top }, { x: x + w, y: bottom }) },
        { points: arc(cx, top, w / 2, ery, 0, Math.PI * 2, 96).slice(0, -1), closed: true },
        { points: arc(cx, bottom, w / 2, ery, 0, Math.PI) },
        { points: arc(cx, bottom, w / 2, ery, Math.PI, Math.PI * 2), back: true },
      ]);
    }
  }
}

/* The flips mirror the drawing inside the box between the drag's ends. */
function mirrorPoints(points: readonly XY[], shape: ShapeObject): XY[] {
  if (!shape.flipX && !shape.flipY) return [...points];
  const cx = (shape.start.x + shape.end.x) / 2;
  const cy = (shape.start.y + shape.end.y) / 2;
  return points.map((point) => ({ x: shape.flipX ? 2 * cx - point.x : point.x, y: shape.flipY ? 2 * cy - point.y : point.y }));
}
function mirror(parts: ShapePart[], shape: ShapeObject): ShapePart[] {
  if (!shape.flipX && !shape.flipY) return parts;
  return parts.map((part) => ({ ...part, points: mirrorPoints(part.points, shape) }));
}

/* A connector's run as it is painted in its own frame (flips applied, its turn not): start, the elbow's corners, end. */
export const connectorPath = (shape: ShapeObject): XY[] => mirrorPoints(routeOf(shape), shape);

/* The point halfway along a polyline, by length. */
export function pathMidpoint(points: readonly XY[]): XY {
  const lengths = points.slice(1).map((point, index) => Math.hypot(point.x - points[index].x, point.y - points[index].y));
  let left = lengths.reduce((sum, length) => sum + length, 0) / 2;
  for (let index = 0; index < lengths.length; index += 1) {
    if (left <= lengths[index] && lengths[index] > 0) {
      const t = left / lengths[index];
      const a = points[index];
      const b = points[index + 1];
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    left -= lengths[index];
  }
  return points[points.length - 1] ?? { x: 0, y: 0 };
}

/* Captions are set in the text boxes' type; this size until the Text tool's own is taken when one is first written, one line tall until it is measured. */
export const CAPTION_FONT_SIZE = 16;
/* The paper kept clear around a caption, in page units, so the line breaks a little before its text. */
export const CAPTION_PAD = 4;
export const captionSizeOf = (shape: ShapeObject): CaptionSize => shape.captionSize ?? { width: Math.max(1, (shape.caption?.length ?? 0) * CAPTION_FONT_SIZE * 0.55), height: CAPTION_FONT_SIZE * 1.16, fontSize: CAPTION_FONT_SIZE };

/* The caption's knock-out in the connector's own frame: its laid-out box, padded, centered on the run's middle; null without a caption. */
export function captionBox(shape: ShapeObject): Box | null {
  if (!isConnectorShape(shape) || !shape.caption) return null;
  const size = captionSizeOf(shape);
  const middle = pathMidpoint(connectorPath(shape));
  return { minX: middle.x - size.width / 2 - CAPTION_PAD, minY: middle.y - size.height / 2 - CAPTION_PAD, maxX: middle.x + size.width / 2 + CAPTION_PAD, maxY: middle.y + size.height / 2 + CAPTION_PAD };
}

const partsCache = new WeakMap<ShapeObject, ShapePart[]>();
export function shapeParts(shape: ShapeObject): ShapePart[] {
  let parts = partsCache.get(shape);
  if (!parts) {
    parts = mirror(build(shape), shape);
    partsCache.set(shape, parts);
  }
  return parts;
}

const fmt = (value: number) => String(Math.round(value * 100) / 100);
export const partPath = (part: ShapePart) => `M${part.points.map((point) => `${fmt(point.x)} ${fmt(point.y)}`).join("L")}${part.closed ? "Z" : ""}`;

const boundsCache = new WeakMap<ShapeObject, Box>();
/* The painted extent: every sampled point, padded by half the stroke, and a connector's caption. */
export function shapeBounds(shape: ShapeObject): Box {
  const cached = boundsCache.get(shape);
  if (cached) return cached;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const part of shapeParts(shape)) {
    for (const point of part.points) {
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
    }
  }
  const pad = shape.width / 2;
  const caption = captionBox(shape);
  const box = caption
    ? { minX: Math.min(minX - pad, caption.minX), minY: Math.min(minY - pad, caption.minY), maxX: Math.max(maxX + pad, caption.maxX), maxY: Math.max(maxY + pad, caption.maxY) }
    : { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
  boundsCache.set(shape, box);
  return box;
}

export const translateShape = (shape: ShapeObject, dx: number, dy: number): ShapeObject => ({
  ...shape,
  start: { x: shape.start.x + dx, y: shape.start.y + dy },
  end: { x: shape.end.x + dx, y: shape.end.y + dy },
  ...(shape.waypoints ? { waypoints: shape.waypoints.map((point) => ({ x: point.x + dx, y: point.y + dy })) } : {}),
});

/* Mirroring across a line through `center`: the box moves to its mirrored place and the drawing flips inside it. */
export function flipShape(shape: ShapeObject, axis: "horizontal" | "vertical", center: XY): ShapeObject {
  const mx = (shape.start.x + shape.end.x) / 2;
  const my = (shape.start.y + shape.end.y) / 2;
  if (axis === "horizontal") return { ...translateShape(shape, 2 * (center.x - mx), 0), flipX: !shape.flipX };
  return { ...translateShape(shape, 0, 2 * (center.y - my)), flipY: !shape.flipY };
}

/* True when the drag is too small to be a shape: a tap makes nothing. */
export const tooSmall = (start: XY, end: XY, minimum: number) => Math.abs(end.x - start.x) < minimum && Math.abs(end.y - start.y) < minimum;
