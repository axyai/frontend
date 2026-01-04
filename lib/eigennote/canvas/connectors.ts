import type { XY } from "@/lib/eigennote/canvas/geometry";
import { distanceToSegment, pointInPolygon } from "@/lib/eigennote/canvas/hitTest";
import { localBounds, objectBounds, objectCenter, rotationOf, toLocalPoint, toPagePoint, translateObject, type BoardObject } from "@/lib/eigennote/canvas/objects";
import { connectorPath, isConnectorShape, pathMidpoint, type ConnectorBinding, type ShapeObject } from "@/lib/eigennote/canvas/shapes";
import type { Box } from "@/lib/eigennote/canvas/strokes";
import { TEXT_LINE_HEIGHT, type TextObject } from "@/lib/eigennote/canvas/text";
import type { ShapeId } from "@/lib/eigennote/ToolSettings";

/* Bound connectors, a deviation beyond the port: Eigennote's lines and arrows are free geometry, so moving the box an arrow points at leaves it behind. Here a line or an arrow may bind either end to a box shape, a text box, a LaTeX block, a calculation, a table, or an image (never ink, lines, curves, axes, or braces), after Excalidraw's bound arrows (excalidraw#6546, elbow arrows in #8299, a bind distance that holds on screen in #8927) and tldraw's normalized anchors. A binding names its target and a point in fractions of the target's own unturned box; a precise end aims at that point, any other at the target's center, and lands where the line toward it meets the target's outline (the ellipse of a circle or a sphere, the diamond's sides, the turned box for the rest, as TeXeR's TikzCanvas `boundary()` stops its edges), a few units short so a head shows whole. An elbow runs in upright segments between the two bound boxes only (not general obstacle avoidance): it leaves each box square to the side its anchor is on with a short stub, then takes the fewest bends (HV, VH, HVH, VHV) whose segments clear both boxes, else the shortest. Everything is pure and in page units: board.ts routes every write except undo and redo through `rerouteConnectors`, so whatever moves a target carries its connectors in the same undo step. */

/* Screen pixels within which an end binds (divided by the sheet's scale, so it holds at every zoom), and page units between a bound end and the outline it meets, and of an elbow's stub. */
export const BIND_DISTANCE = 16;
export const END_GAP = 4;
export const ELBOW_STUB = 20;
const EPSILON = 1e-6;
const SAME = 0.01;

export const isConnector = (object: BoardObject): object is ShapeObject => object.kind === "shape" && isConnectorShape(object);

const boxShapes: readonly ShapeId[] = ["rectangle", "circle", "triangle", "diamond", "star", "parallelogram", "trapezoid", "ngon", "bubble", "cube", "sphere", "cone", "cylinder"];

/* What an end can bind to: box shapes and every block, never ink, lines, curves, axes, or braces. */
export const canBind = (object: BoardObject) =>
  object.kind === "shape" ? boxShapes.includes(object.shape) : object.kind === "text" || object.kind === "latex" || object.kind === "calc" || object.kind === "table" || object.kind === "image";

const needsRouting = (object: BoardObject) => isConnector(object) && Boolean(object.startBinding || object.endBinding || object.route === "elbow");

// Outlines

const outlineCache = new WeakMap<BoardObject, XY[]>();

/* The outline an end meets, in the target's own unturned frame, grown by `grow`: an ellipse for the circle and the sphere, the diamond's four sides, the box for everything else. */
function outlineOf(target: BoardObject, grow = 0): XY[] {
  if (grow === 0) {
    const cached = outlineCache.get(target);
    if (cached) return cached;
  }
  const box = localBounds(target);
  const minX = box.minX - grow;
  const minY = box.minY - grow;
  const maxX = box.maxX + grow;
  const maxY = box.maxY + grow;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  let outline: XY[];
  if (target.kind === "shape" && (target.shape === "circle" || target.shape === "sphere")) {
    const rx = (maxX - minX) / 2;
    const ry = (maxY - minY) / 2;
    outline = Array.from({ length: 64 }, (_, index) => {
      const angle = (index / 64) * Math.PI * 2;
      return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
    });
  } else if (target.kind === "shape" && target.shape === "diamond") {
    outline = [
      { x: cx, y: minY },
      { x: maxX, y: cy },
      { x: cx, y: maxY },
      { x: minX, y: cy },
    ];
  } else {
    outline = [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
    ];
  }
  if (grow === 0) outlineCache.set(target, outline);
  return outline;
}

function edgeDistance(polygon: readonly XY[], point: XY) {
  let least = Infinity;
  for (let index = 0; index < polygon.length; index += 1) least = Math.min(least, distanceToSegment(point, polygon[index], polygon[(index + 1) % polygon.length]));
  return least;
}

/* How far along the ray from `from` through `to`, in multiples of the distance between them, the ray first meets the polygon's outline; null when it misses. */
function firstCrossing(polygon: readonly XY[], from: XY, to: XY): number | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let best: number | null = null;
  for (let index = 0; index < polygon.length; index += 1) {
    const p = polygon[index];
    const q = polygon[(index + 1) % polygon.length];
    const ex = q.x - p.x;
    const ey = q.y - p.y;
    const denominator = dx * ey - dy * ex;
    if (Math.abs(denominator) < EPSILON) continue;
    const t = ((p.x - from.x) * ey - (p.y - from.y) * ex) / denominator;
    const u = ((p.x - from.x) * dy - (p.y - from.y) * dx) / denominator;
    if (t >= 0 && u >= 0 && u <= 1 && (best === null || t < best)) best = t;
  }
  return best;
}

/* The outline drawn on a target while an end would bind to it, a few units outside the target's own and turned with it, in page units. */
export const bindingOutline = (target: BoardObject): XY[] => outlineOf(target, 3).map((point) => toPagePoint(target, point));

// Ends

/* The page point of an anchor, fractions of the target's own unturned box. */
export function anchorPoint(target: BoardObject, anchor: XY): XY {
  const box = localBounds(target);
  return toPagePoint(target, { x: box.minX + anchor.x * (box.maxX - box.minX), y: box.minY + anchor.y * (box.maxY - box.minY) });
}

/* Where a bound end aims: its anchor when precise, the target's center otherwise (the center a turn leaves in place). */
const aimOf = (target: BoardObject, binding: ConnectorBinding) => (binding.precise ? anchorPoint(target, binding.anchor) : objectCenter(target));

/* Where a bound end lands: on the line from `from` toward the end's aim, where it first meets the target's outline, stood off by the gap. From inside the target, or when the line passes it by, the aim itself. */
function landing(target: BoardObject, aim: XY, from: XY): XY {
  const polygon = outlineOf(target);
  const f = toLocalPoint(target, from);
  const a = toLocalPoint(target, aim);
  const length = Math.hypot(a.x - f.x, a.y - f.y);
  if (length < EPSILON || pointInPolygon(f.x, f.y, polygon)) return aim;
  const t = firstCrossing(polygon, f, a);
  if (t === null) return aim;
  const back = Math.max(0, t * length - END_GAP) / length;
  return toPagePoint(target, { x: f.x + (a.x - f.x) * back, y: f.y + (a.y - f.y) * back });
}

/* A connector's run as it is painted on the page: its flips and its turn applied. */
function paintedRun(shape: ShapeObject): XY[] {
  const run = connectorPath(shape);
  return rotationOf(shape) ? run.map((point) => toPagePoint(shape, point)) : run;
}

/* A connector's two painted ends on the page, which its end handles stand on. */
export function connectorEnds(shape: ShapeObject): { start: XY; end: XY } {
  const run = paintedRun(shape);
  return { start: run[0], end: run[run.length - 1] };
}

/* The end under a point, within `reach` page units; the nearer when both are. */
export function endAt(shape: ShapeObject, point: XY, reach: number): "start" | "end" | null {
  const { start, end } = connectorEnds(shape);
  const toStart = Math.hypot(point.x - start.x, point.y - start.y);
  const toEnd = Math.hypot(point.x - end.x, point.y - end.y);
  if (Math.min(toStart, toEnd) > reach) return null;
  return toStart <= toEnd ? "start" : "end";
}

/* The connector with one end taken to `point` and bound to `binding`, or freed, with its turn and flips laid into its points, ready to be routed. */
export function withEnd(shape: ShapeObject, end: "start" | "end", point: XY, binding: ConnectorBinding | null): ShapeObject {
  const run = paintedRun(shape);
  const next: ShapeObject = { ...shape, start: end === "start" ? point : run[0], end: end === "end" ? point : run[run.length - 1], waypoints: shape.route === "elbow" ? run.slice(1, -1) : undefined, rotation: undefined, flipX: false, flipY: false };
  return end === "start" ? { ...next, startBinding: binding ?? undefined } : { ...next, endBinding: binding ?? undefined };
}

export type BindCandidate = { target: BoardObject; binding: ConnectorBinding };

/* Whether a point is inside a target's outline, and how far it is from that outline, in page units. */
function reachOf(target: BoardObject, point: XY) {
  const polygon = outlineOf(target);
  const local = toLocalPoint(target, point);
  return { local, inside: pointInPolygon(local.x, local.y, polygon), distance: edgeDistance(polygon, local) };
}

const areaOf = (object: BoardObject) => {
  const box = localBounds(object);
  return (box.maxX - box.minX) * (box.maxY - box.minY);
};

/* The object an end at `point` would bind to: the topmost that can be bound whose outline holds the point or comes within `reach` (page units), never one named in `ignore` (the connector, the other end's target). A label grouped inside a shape gives way to the largest member of its group that holds the point, so an arrow drawn to a labeled box binds the box. Dropped well inside it, farther than `reach` from its outline, the end is precise. */
export function bindTarget(objects: readonly BoardObject[], point: XY, reach: number, ignore: readonly (string | undefined)[]): BindCandidate | null {
  const usable = (object: BoardObject) => !ignore.includes(object.id) && canBind(object);
  for (let index = objects.length - 1; index >= 0; index -= 1) {
    let target = objects[index];
    if (!usable(target)) continue;
    let near = reachOf(target, point);
    if (!near.inside && near.distance > reach) continue;
    const group = target.group;
    if (group) {
      for (const member of objects) {
        if (member === target || member.group !== group || !usable(member) || areaOf(member) <= areaOf(target)) continue;
        const holds = reachOf(member, point);
        if (holds.inside) {
          target = member;
          near = holds;
        }
      }
    }
    const box = localBounds(target);
    const fraction = (value: number, min: number, max: number) => (max - min < EPSILON ? 0.5 : Math.min(1, Math.max(0, (value - min) / (max - min))));
    return { target, binding: { id: target.id, anchor: { x: fraction(near.local.x, box.minX, box.maxX), y: fraction(near.local.y, box.minY, box.maxY) }, precise: near.inside && near.distance > reach } };
  }
  return null;
}

// Elbows

type End = { point: XY; target?: BoardObject; binding?: ConnectorBinding };
type Side = "left" | "right" | "top" | "bottom";
const NORMALS: Readonly<Record<Side, XY>> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } };

const grownBox = (box: Box, by: number): Box => ({ minX: box.minX - by, minY: box.minY - by, maxX: box.maxX + by, maxY: box.maxY + by });

/* The side of a box a ray from its center toward `toward` leaves through. */
function sideToward(box: Box, toward: XY): Side {
  const dx = (toward.x - (box.minX + box.maxX) / 2) / Math.max(EPSILON, (box.maxX - box.minX) / 2);
  const dy = (toward.y - (box.minY + box.maxY) / 2) / Math.max(EPSILON, (box.maxY - box.minY) / 2);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "bottom" : "top";
}

/* The side of a box nearest a point. */
function nearestSide(box: Box, point: XY): Side {
  const away: Record<Side, number> = { left: Math.abs(point.x - box.minX), right: Math.abs(box.maxX - point.x), top: Math.abs(point.y - box.minY), bottom: Math.abs(box.maxY - point.y) };
  return (["left", "right", "top", "bottom"] as const).reduce((best, side) => (away[side] < away[best] ? side : best));
}

/* Where on a side an elbow leaves: the side's middle, or the point on it level with `near`. */
function portOn(box: Box, side: Side, near?: XY): XY {
  const x = near ? Math.min(box.maxX, Math.max(box.minX, near.x)) : (box.minX + box.maxX) / 2;
  const y = near ? Math.min(box.maxY, Math.max(box.minY, near.y)) : (box.minY + box.maxY) / 2;
  if (side === "left") return { x: box.minX, y };
  if (side === "right") return { x: box.maxX, y };
  if (side === "top") return { x, y: box.minY };
  return { x, y: box.maxY };
}

type Port = { point: XY; stub: XY; box: Box | null };

/* How an elbow leaves one end: a free end from its own point; a bound one from the side of its target's upright box that its anchor is on (a precise anchor's nearest side, otherwise the side facing the other end), a stub's length square to that side. */
function portOf(self: End, other: End): Port {
  if (!self.target || !self.binding) return { point: self.point, stub: self.point, box: null };
  const inner = objectBounds(self.target);
  const anchor = self.binding.precise ? anchorPoint(self.target, self.binding.anchor) : null;
  const toward = other.target && other.binding ? aimOf(other.target, other.binding) : other.point;
  const side = anchor ? nearestSide(inner, anchor) : sideToward(inner, toward);
  const point = portOn(grownBox(inner, END_GAP), side, anchor ?? undefined);
  const normal = NORMALS[side];
  return { point, stub: { x: point.x + normal.x * ELBOW_STUB, y: point.y + normal.y * ELBOW_STUB }, box: inner };
}

/* Points one after another with repeats dropped and any point that only continues a straight run removed; a point where the run turns back is kept, so such a path can be refused. */
function simplify(points: readonly XY[]): XY[] {
  const out: XY[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - point.x) < SAME && Math.abs(last.y - point.y) < SAME) continue;
    out.push(point);
    while (out.length >= 3) {
      const [p, m, q] = out.slice(-3);
      const vertical = Math.abs(p.x - m.x) < SAME && Math.abs(m.x - q.x) < SAME && (m.y - p.y) * (q.y - m.y) >= 0;
      const horizontal = Math.abs(p.y - m.y) < SAME && Math.abs(m.y - q.y) < SAME && (m.x - p.x) * (q.x - m.x) >= 0;
      if (!vertical && !horizontal) break;
      out.splice(out.length - 2, 1);
    }
  }
  return out;
}

/* Whether an upright segment passes through a box's inside. */
const crossesInside = (p: XY, q: XY, box: Box) => Math.max(p.x, q.x) > box.minX + 0.5 && Math.min(p.x, q.x) < box.maxX - 0.5 && Math.max(p.y, q.y) > box.minY + 0.5 && Math.min(p.y, q.y) < box.maxY - 0.5;

/* A path clears when no segment turns back on the one before it or passes through either box. */
function clears(path: readonly XY[], boxes: readonly Box[]) {
  for (let index = 1; index < path.length; index += 1) {
    const p = path[index - 1];
    const q = path[index];
    if (index >= 2) {
      const o = path[index - 2];
      if ((p.x - o.x) * (q.x - p.x) + (p.y - o.y) * (q.y - p.y) < 0) return false;
    }
    if (boxes.some((box) => crossesInside(p, q, box))) return false;
  }
  return true;
}

const lengthOf = (path: readonly XY[]) => path.slice(1).reduce((sum, point, index) => sum + Math.abs(point.x - path[index].x) + Math.abs(point.y - path[index].y), 0);

/* The elbow from one end to the other: every candidate between the two stubs (straight when they line up, HV, VH, HVH through the middle or around either side, VHV likewise), scored by whether it clears both boxes, then by its bends, then by its length. */
function elbowPath(start: End, end: End): XY[] {
  const from = portOf(start, end);
  const to = portOf(end, start);
  const a = from.stub;
  const b = to.stub;
  const boxes = [from.box, to.box].filter((box): box is Box => box !== null);
  const around = boxes.reduce((all, box) => ({ minX: Math.min(all.minX, box.minX), minY: Math.min(all.minY, box.minY), maxX: Math.max(all.maxX, box.maxX), maxY: Math.max(all.maxY, box.maxY) }), {
    minX: Math.min(a.x, b.x),
    minY: Math.min(a.y, b.y),
    maxX: Math.max(a.x, b.x),
    maxY: Math.max(a.y, b.y),
  });
  const hv = [a, { x: b.x, y: a.y }, b];
  const vh = [a, { x: a.x, y: b.y }, b];
  const hvh = (x: number) => [a, { x, y: a.y }, { x, y: b.y }, b];
  const vhv = (y: number) => [a, { x: a.x, y }, { x: b.x, y }, b];
  /* In the order a tie goes: straight, the turns through the middle (so two stubs that each turn once meet halfway rather than at one end), one corner along the longer way first, then around either side. */
  const wide = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
  const middles: XY[][] = [];
  if (Math.abs(a.x - b.x) < SAME || Math.abs(a.y - b.y) < SAME) middles.push([a, b]);
  middles.push(...(wide ? [hvh((a.x + b.x) / 2), vhv((a.y + b.y) / 2), hv, vh] : [vhv((a.y + b.y) / 2), hvh((a.x + b.x) / 2), vh, hv]));
  middles.push(hvh(around.minX - ELBOW_STUB), hvh(around.maxX + ELBOW_STUB), vhv(around.minY - ELBOW_STUB), vhv(around.maxY + ELBOW_STUB));
  let best: { path: XY[]; score: readonly number[] } | null = null;
  for (const middle of middles) {
    const path = simplify([from.point, ...middle, to.point]);
    const score = [clears(path, boxes) ? 0 : 1, path.length - 2, lengthOf(path)];
    if (!best || score[0] < best.score[0] || (score[0] === best.score[0] && (score[1] < best.score[1] || (score[1] === best.score[1] && score[2] < best.score[2] - SAME)))) best = { path, score };
  }
  return best?.path ?? [from.point, to.point];
}

// Routing

const near = (a: XY, b: XY) => Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON;

/* The connector on its new run, its turn and flips laid into the points; the same object when nothing would change. */
function settle(shape: ShapeObject, path: readonly XY[]): ShapeObject {
  const start = path[0];
  const end = path[path.length - 1];
  const waypoints = path.slice(1, -1);
  const elbow = shape.route === "elbow";
  const held = elbow ? (shape.waypoints ?? []) : [];
  const same = !rotationOf(shape) && !shape.flipX && !shape.flipY && near(shape.start, start) && near(shape.end, end) && held.length === waypoints.length && held.every((point, index) => near(point, waypoints[index]));
  if (same) return shape;
  return { ...shape, start, end, waypoints: elbow ? waypoints : undefined, rotation: undefined, flipX: false, flipY: false };
}

/* Work a connector's ends and corners out again from its targets as `lookup` finds them: bound ends land on their targets, free ends stay where they are painted, and an elbow takes its corners. An unbound straight line comes back as it was. */
export function routeConnector(shape: ShapeObject, lookup: (id: string) => BoardObject | undefined): ShapeObject {
  if (!isConnectorShape(shape)) return shape;
  const bound = (binding?: ConnectorBinding) => {
    const target = binding ? lookup(binding.id) : undefined;
    return target && target.id !== shape.id && canBind(target) ? target : undefined;
  };
  const startTarget = bound(shape.startBinding);
  const endTarget = bound(shape.endBinding);
  if (!startTarget && !endTarget && shape.route !== "elbow") return shape;
  const run = paintedRun(shape);
  const start: End = { point: run[0], target: startTarget, binding: startTarget ? shape.startBinding : undefined };
  const end: End = { point: run[run.length - 1], target: endTarget, binding: endTarget ? shape.endBinding : undefined };
  if (shape.route === "elbow") return settle(shape, elbowPath(start, end));
  const startAim = start.target && start.binding ? aimOf(start.target, start.binding) : start.point;
  const endAim = end.target && end.binding ? aimOf(end.target, end.binding) : end.point;
  return settle(shape, [start.target ? landing(start.target, startAim, endAim) : start.point, end.target ? landing(end.target, endAim, startAim) : end.point]);
}

/* Whether a connector's end was moved by the write itself, as a move, resize, turn, or flip of the connector does. */
function endMoved(was: ShapeObject, now: ShapeObject, end: "start" | "end") {
  const before = connectorEnds(was);
  const after = connectorEnds(now);
  const a = end === "start" ? before.start : before.end;
  const b = end === "start" ? after.start : after.end;
  return Math.hypot(a.x - b.x, a.y - b.y) > SAME;
}

/* The store's one rule for connectors, applied to every write of a page's objects except undo and redo (whose snapshots already agree): `before` is the page as the write found it (or as its open edit began) and `after` what the write puts there. An end whose target is gone (deleted, erased, cut) is unbound and keeps its last place; an end the write moved while its target stayed (the connector moved, resized, turned, or flipped without it) is unbound too; an end the write bound or freed itself (a drawn connector, a dragged end, a copy) is taken as it is. Every connector bound to an object that changed, and every connector that changed, is then routed again, so a target moved, resized, turned, flipped, or retyped carries its connectors in the same step. Locked connectors are left alone, bindings and all. Returns `after` itself when nothing needs it. */
export function rerouteConnectors(before: readonly BoardObject[], after: readonly BoardObject[]): readonly BoardObject[] {
  if (before === after || !after.some(needsRouting)) return after;
  const old = new Map(before.map((object) => [object.id, object]));
  const now = new Map(after.map((object) => [object.id, object]));
  const changed = (id: string) => old.get(id) !== now.get(id);
  let out: BoardObject[] | null = null;
  after.forEach((object, index) => {
    if (!isConnector(object) || object.locked || !needsRouting(object)) return;
    const previous = old.get(object.id);
    const was = previous && isConnector(previous) ? previous : undefined;
    let next: ShapeObject = object;
    for (const end of ["start", "end"] as const) {
      const binding = end === "start" ? next.startBinding : next.endBinding;
      if (!binding) continue;
      const target = now.get(binding.id);
      const lost = !target || target.id === object.id || !canBind(target);
      const leftBehind = was !== undefined && (end === "start" ? was.startBinding : was.endBinding) === binding && !changed(binding.id) && endMoved(was, object, end);
      if (lost || leftBehind) next = end === "start" ? { ...next, startBinding: undefined } : { ...next, endBinding: undefined };
    }
    const targetsChanged = [next.startBinding, next.endBinding].some((binding) => binding !== undefined && changed(binding.id));
    if (next === object && was === object && !targetsChanged) return;
    const routed = routeConnector(next, (id) => now.get(id));
    if (routed !== object) {
      out ??= [...after];
      out[index] = routed;
    }
  });
  return out ?? after;
}

/* While objects are dragged (drawn moved by the drag, not yet stored), the connectors bound to them that stay behind, routed as if the drag had landed, by id. */
export function connectorsFollowing(objects: readonly BoardObject[], moving: ReadonlySet<string>, dx: number, dy: number): Map<string, ShapeObject> {
  const result = new Map<string, ShapeObject>();
  if ((dx === 0 && dy === 0) || moving.size === 0 || !objects.some(needsRouting)) return result;
  const byId = new Map(objects.map((object) => [object.id, object]));
  const moved = new Map<string, BoardObject>();
  const lookup = (id: string) => {
    const base = byId.get(id);
    if (!base || !moving.has(id)) return base;
    let shifted = moved.get(id);
    if (!shifted) {
      shifted = translateObject(base, dx, dy);
      moved.set(id, shifted);
    }
    return shifted;
  };
  for (const object of objects) {
    if (!isConnector(object) || object.locked || moving.has(object.id)) continue;
    if (![object.startBinding?.id, object.endBinding?.id].some((id) => id !== undefined && moving.has(id))) continue;
    result.set(object.id, routeConnector(object, lookup));
  }
  return result;
}

/* The connectors bound to any of `ids`, which a move or a resize of those objects carries along and so must not snap to. */
export function connectorsBoundTo(objects: readonly BoardObject[], ids: ReadonlySet<string>): string[] {
  return objects.filter((object) => isConnector(object) && [object.startBinding?.id, object.endBinding?.id].some((id) => id !== undefined && ids.has(id))).map((object) => object.id);
}

/* The transient text box a caption is written in: at the run's middle in the connector's own frame, in the caption's type size (or `fontSize`, the Text tool's, for a first caption), the connector's color, centered. Never stored: what is typed becomes the connector's `caption`. */
export function captionDraft(shape: ShapeObject, fontSize: number): TextObject {
  const size = shape.caption && shape.captionSize ? shape.captionSize : { width: 1, height: (shape.captionSize?.fontSize ?? fontSize) * TEXT_LINE_HEIGHT, fontSize: shape.captionSize?.fontSize ?? fontSize };
  const middle = pathMidpoint(connectorPath(shape));
  return {
    id: `caption-${shape.id}`,
    kind: "text",
    x: middle.x - size.width / 2,
    y: middle.y - size.height / 2,
    text: shape.caption ?? "",
    fontSize: size.fontSize,
    bold: false,
    italic: false,
    underline: false,
    align: "center",
    color: shape.color,
    width: size.width,
    height: size.height,
    locked: false,
  };
}

/* A copy's bindings: to the copies made in the same operation (`ids` maps an original's id to its copy's), and none to anything left behind. */
export function rebind(object: BoardObject, ids: ReadonlyMap<string, string>): BoardObject {
  if (object.kind !== "shape" || !(object.startBinding || object.endBinding)) return object;
  const map = (binding?: ConnectorBinding) => {
    const id = binding ? ids.get(binding.id) : undefined;
    return binding && id ? { ...binding, id } : undefined;
  };
  return { ...object, startBinding: map(object.startBinding), endBinding: map(object.endBinding) };
}
