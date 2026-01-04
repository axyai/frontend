import { boxAround, rotateAbout, turnedCorners } from "@/lib/eigennote/canvas/geometry";
import { isInk, localBounds, objectBounds, objectCenter, rotationOf, toLocalPoint, toPagePoint, type BoardObject } from "@/lib/eigennote/canvas/objects";
import { captionBox, picksInsideBox, shapeParts } from "@/lib/eigennote/canvas/shapes";
import { densify, strokeBounds, widthAt, type Box, type InkPoint, type Stroke } from "@/lib/eigennote/canvas/strokes";
import { TRANSPARENT_FILL } from "@/lib/eigennote/ToolSettings";

/* Geometry for picking, erasing, and lassoing, all in page units. The frontend asks Fabric (bounding boxes and object centers); on a curved stroke a bounding box covers a lot of empty paper, so picking and erasing ink here measure the distance to the ink itself, with the frontend's radii and rules. Closed shapes and blocks are picked anywhere inside their box, as Fabric picks them; lines and curves near their line. The lasso goes by painted geometry, not centers: any pixel inside the loop selects (hitTest.test.ts). */

type XY = { x: number; y: number };

export function distanceToSegment(p: XY, a: XY, b: XY) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

const cross = (o: XY, a: XY, b: XY) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

function segmentsCross(a: XY, b: XY, c: XY, d: XY) {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function segmentDistance(a: XY, b: XY, c: XY, d: XY) {
  if (segmentsCross(a, b, c, d)) return 0;
  return Math.min(distanceToSegment(a, c, d), distanceToSegment(b, c, d), distanceToSegment(c, a, b), distanceToSegment(d, a, b));
}

const boxesTouch = (box: Box, a: XY, b: XY, reach: number) =>
  Math.max(a.x, b.x) >= box.minX - reach && Math.min(a.x, b.x) <= box.maxX + reach && Math.max(a.y, b.y) >= box.minY - reach && Math.min(a.y, b.y) <= box.maxY + reach;

/* Whether the swept segment a to b (a pointer's path between two events; a equals b for a click) comes within `reach` of the painted ink. */
export function strokeNear(stroke: Stroke, a: XY, b: XY, reach: number) {
  if (!boxesTouch(strokeBounds(stroke), a, b, reach)) return false;
  const points = stroke.points;
  if (points.length === 1) return distanceToSegment(points[0], a, b) <= reach + widthAt(stroke, points[0].p) / 2;
  for (let i = 1; i < points.length; i++) {
    const half = Math.max(widthAt(stroke, points[i - 1].p), widthAt(stroke, points[i].p)) / 2;
    if (segmentDistance(points[i - 1], points[i], a, b) <= reach + half) return true;
  }
  return false;
}

/* Objects Fabric would pick anywhere inside their box: closed shapes, solids, blocks, tables, and images. */
const pickedByBox = (object: BoardObject) => !isInk(object) && (object.kind !== "shape" || picksInsideBox(object));

/* Whether the swept segment a to b comes within `reach` of what the object paints: ink and open shapes by their line, everything else by its box. A turned object is tested in its own frame: the pointer's path is turned back by the same angle, which keeps every distance. */
export function objectNear(object: BoardObject, a: XY, b: XY, reach: number) {
  if (rotationOf(object)) return nearInFrame(object, toLocalPoint(object, a), toLocalPoint(object, b), reach);
  return nearInFrame(object, a, b, reach);
}

function nearInFrame(object: BoardObject, a: XY, b: XY, reach: number) {
  if (isInk(object)) return strokeNear(object, a, b, reach);
  if (!boxesTouch(localBounds(object), a, b, reach)) return false;
  if (object.kind !== "shape" || pickedByBox(object)) return true;
  /* A connector's caption is picked anywhere on its knock-out, like a text box. */
  const caption = captionBox(object);
  if (caption && boxesTouch(caption, a, b, reach)) return true;
  const half = object.width / 2;
  return shapeParts(object).some((part) => {
    const points = part.points;
    const count = part.closed ? points.length + 1 : points.length;
    for (let i = 1; i < count; i++) {
      if (segmentDistance(points[i - 1], points[i % points.length], a, b) <= reach + half) return true;
    }
    return false;
  });
}

/* The topmost object under a point, the last painted winning as it does on the canvas. */
export function objectAt(objects: readonly BoardObject[], point: XY, tolerance: number) {
  for (let i = objects.length - 1; i >= 0; i--) {
    if (objectNear(objects[i], point, point, tolerance)) return objects[i];
  }
  return undefined;
}

/* Cut away the ink within `radius` of the eraser's path a to b. Returns the surviving runs (each at least two samples; lone samples would read as stray dots), or null when the eraser missed the stroke. */
export function eraseFromStroke(stroke: Stroke, a: XY, b: XY, radius: number): InkPoint[][] | null {
  /* Turned ink is cut in its own frame, and the pieces come back as page points with the turn baked in, so each piece is an ordinary unturned stroke. */
  const turn = rotationOf(stroke);
  const from = turn ? toLocalPoint(stroke, a) : a;
  const to = turn ? toLocalPoint(stroke, b) : b;
  if (!strokeNear(stroke, from, to, radius)) return null;
  const points = densify(stroke.points, Math.max(0.5, Math.min(2, radius / 3)));
  const runs: InkPoint[][] = [];
  let run: InkPoint[] = [];
  for (const point of points) {
    if (distanceToSegment(point, from, to) <= radius + widthAt(stroke, point.p) / 2) {
      if (run.length > 1) runs.push(run);
      run = [];
    } else {
      run.push(point);
    }
  }
  if (run.length > 1) runs.push(run);
  if (!turn) return runs;
  const center = objectCenter(stroke);
  return runs.map((kept) => kept.map((point) => ({ ...rotateAbout(point, center, turn), p: point.p })));
}

/* Ray casting, as the frontend's pointInPolygon. */
export function pointInPolygon(x: number, y: number, polygon: readonly XY[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/* The frontend ignores a lasso of fewer than five samples; a tap is not a lasso. */
export const MIN_LASSO_POINTS = 5;

/* What an object paints, as the lasso sees it, on the page with its turn applied: polylines with the half width of the line at each sample, and whether the area a closed one bounds is painted too. Ink is its samples at their pressure's width; a shape is its parts, with the inside counted only for a filled part whose fill is not transparent and for a solid head, and a connector's caption as its knock-out; a text box, LaTeX block, calculation, table, or image is its whole box. */
type Trace = { points: readonly XY[]; closed: boolean; area: boolean; halves: readonly number[] };

function traces(object: BoardObject): Trace[] {
  const turn = rotationOf(object);
  const onPage = (points: readonly XY[]) => (turn ? points.map((point) => toPagePoint(object, point)) : points);
  if (isInk(object)) return [{ points: onPage(object.points), closed: false, area: false, halves: object.points.map((point) => widthAt(object, point.p) / 2) }];
  if (object.kind === "shape") {
    const painted = object.fill !== TRANSPARENT_FILL;
    const parts = shapeParts(object).map((part): Trace => {
      const area = part.closed && (part.paint === "head" || (part.paint === "filled" && painted));
      const half = part.paint === "head" ? 0.5 : object.width / 2;
      return { points: onPage(part.points), closed: part.closed, area, halves: part.points.map(() => half) };
    });
    const caption = captionBox(object);
    return caption ? [...parts, { points: onPage(turnedCorners(caption, 0)), closed: true, area: true, halves: [0, 0, 0, 0] }] : parts;
  }
  return [{ points: turnedCorners(localBounds(object), turn), closed: true, area: true, halves: [0, 0, 0, 0] }];
}

/* A selection region: a closed polygon on the page, its edges with their boxes so most of them are skipped without measuring. */
type Region = { points: readonly XY[]; box: Box; edges: { a: XY; b: XY; box: Box }[] };

function regionOf(points: readonly XY[]): Region {
  const edges = points.map((a, index) => {
    const b = points[(index + 1) % points.length];
    return { a, b, box: boxFromCorners(a, b) };
  });
  return { points, box: boxAround(points), edges };
}

const overlaps = (one: Box, other: Box, reach: number) => one.maxX + reach >= other.minX && one.minX - reach <= other.maxX && one.maxY + reach >= other.minY && one.minY - reach <= other.maxY;

const insideRegion = (region: Region, point: XY) =>
  point.x >= region.box.minX && point.x <= region.box.maxX && point.y >= region.box.minY && point.y <= region.box.maxY && pointInPolygon(point.x, point.y, region.points);

/* Whether any painted pixel of the trace lies in the region: a sample inside it, a region edge within half the line's width of a segment (which also catches a line that crosses the region without a sample inside), or, for a painted area, the region lying inside that area. */
function touches(trace: Trace, region: Region) {
  const { points, halves } = trace;
  if (points.length === 0) return false;
  const widest = Math.max(...halves);
  if (!overlaps(boxAround(points), region.box, widest)) return false;
  if (points.some((point) => insideRegion(region, point))) return true;
  const count = points.length === 1 ? 1 : trace.closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % points.length;
    const a = points[i];
    const b = points[j];
    const reach = Math.max(halves[i], halves[j]);
    const span = boxFromCorners(a, b);
    if (!overlaps(span, region.box, reach)) continue;
    for (const edge of region.edges) {
      if (overlaps(span, edge.box, reach) && segmentDistance(a, b, edge.a, edge.b) <= reach) return true;
    }
  }
  return trace.area && trace.closed && points.length > 2 && pointInPolygon(region.points[0].x, region.points[0].y, points);
}

/* Whether the region wholly holds the trace at its painted width: every sample inside it and no segment within half the line's width of its edge, so neither a loop that dips into a concave lasso between samples nor a thick line whose side pokes out is taken. */
function enclosed(trace: Trace, region: Region) {
  const { points, halves } = trace;
  if (points.length === 0 || !points.every((point) => insideRegion(region, point))) return false;
  const count = points.length === 1 ? 1 : trace.closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % points.length;
    const a = points[i];
    const b = points[j];
    const reach = Math.max(halves[i], halves[j]);
    const span = boxFromCorners(a, b);
    for (const edge of region.edges) {
      if (!overlaps(span, edge.box, reach)) continue;
      if (reach > 0 ? segmentDistance(a, b, edge.a, edge.b) < reach : segmentsCross(a, b, edge.a, edge.b)) return false;
    }
  }
  return true;
}

/* The objects a closed region selects: by default any whose painted geometry reaches into it at all, a single pixel of ink or of a turned shape's outline; with Full selection only, those it wholly encloses. */
function objectsInRegion(objects: readonly BoardObject[], region: Region, full: boolean) {
  return objects.filter((object) => {
    if (!full && !overlaps(objectBounds(object), region.box, isInk(object) ? object.width : 0)) return false;
    const lines = traces(object);
    if (lines.length === 0) return false;
    return full ? lines.every((line) => enclosed(line, region)) : lines.some((line) => touches(line, region));
  });
}

/* Freeform lasso: the loop is closed from its last sample back to its first. Unlike the frontend, which takes an object only when the center of its box falls inside the loop, any painted part of an object inside the loop selects it. */
export function objectsInLasso(objects: readonly BoardObject[], polygon: readonly XY[], full: boolean) {
  if (polygon.length < MIN_LASSO_POINTS) return [];
  return objectsInRegion(objects, regionOf(polygon), full);
}

/* Rectangle lasso, Fabric's drag box, by the same rules as the freeform loop. */
export function objectsInBox(objects: readonly BoardObject[], box: Box, full: boolean) {
  return objectsInRegion(objects, regionOf(turnedCorners(box, 0)), full);
}

export const boxFromCorners = (a: XY, b: XY): Box => ({ minX: Math.min(a.x, b.x), minY: Math.min(a.y, b.y), maxX: Math.max(a.x, b.x), maxY: Math.max(a.y, b.y) });
