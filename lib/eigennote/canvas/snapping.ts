import { isInk, objectBounds, type BoardObject } from "@/lib/eigennote/canvas/objects";
import type { Box, PageBox } from "@/lib/eigennote/canvas/strokes";

/* Object snapping on a board page, after Excalidraw's element alignment snapping (0.17, excalidraw#6256) and its held Mod to suspend it (0.16, excalidraw#6983); beyond the port, since Eigennote places everything by eye. At the start of a move or a resize the other objects' upright bounds on the page are indexed once (a turned object gives the box around its turned corners; pen and marker ink is left out so handwriting never makes guides flicker, except a group of ink, which counts as one box; locked objects are targets), with the page's edges and center lines. Each move then looks up, by binary search, the nearest target within a few screen pixels for the moving box's left, center, and right and its top, middle, and bottom, and the equal gaps beside its neighbors in its row or column; the nearest wins, an edge over a center on a tie. Snap to ruling puts the box's top left on the page's own lattice wherever no object is within reach. Everything is in page units and pure: what to draw comes back with the correction, and nothing is stored. */

export type Ruling = "plain" | "grid" | "lined" | "dots" | "graph";

/* Screen pixels within which a box snaps (divided by the sheet's scale, so it feels the same at every zoom), and the ruling's pitch in page units. */
export const SNAP_DISTANCE = 6;
export const RULING_PITCH = 24;

type Anchor = { value: number; edge: boolean; box: Box };
export type SnapIndex = { boxes: readonly Box[]; xs: readonly Anchor[]; ys: readonly Anchor[]; page: Box };

/* A vertical guide (axis "x") at x = `at` from y = `from` to `to`, or a horizontal one (axis "y"). */
export type SnapGuide = { axis: "x" | "y"; at: number; from: number; to: number };
export type SnapCross = { x: number; y: number };
/* An equal gap: along x (axis "x") from `from` to `to` at height `at`, or along y. */
export type SpacingMark = { axis: "x" | "y"; from: number; to: number; at: number };
export type SnapDrawing = { guides: SnapGuide[]; crosses: SnapCross[]; marks: SpacingMark[] };

const union = (a: Box, b: Box): Box => ({ minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) });
export const shiftBox = (box: Box, dx: number, dy: number): Box => ({ minX: box.minX + dx, minY: box.minY + dy, maxX: box.maxX + dx, maxY: box.maxY + dy });
const EPSILON = 0.01;

/* What the objects that stay put offer to snap to, `moving` being the ids of what is dragged. */
export function snapIndex(objects: readonly BoardObject[], moving: ReadonlySet<string>, page: PageBox): SnapIndex {
  const boxes: Box[] = [];
  const inkGroups = new Map<string, Box>();
  for (const object of objects) {
    if (moving.has(object.id)) continue;
    const box = objectBounds(object);
    if (isInk(object)) {
      if (!object.group) continue;
      const held = inkGroups.get(object.group);
      inkGroups.set(object.group, held ? union(held, box) : box);
    } else boxes.push(box);
  }
  boxes.push(...inkGroups.values());
  const sheet: Box = { minX: 0, minY: 0, maxX: page.width, maxY: page.height };
  const xs: Anchor[] = [];
  const ys: Anchor[] = [];
  for (const box of [...boxes, sheet]) {
    xs.push({ value: box.minX, edge: true, box }, { value: (box.minX + box.maxX) / 2, edge: false, box }, { value: box.maxX, edge: true, box });
    ys.push({ value: box.minY, edge: true, box }, { value: (box.minY + box.maxY) / 2, edge: false, box }, { value: box.maxY, edge: true, box });
  }
  xs.sort((a, b) => a.value - b.value);
  ys.sort((a, b) => a.value - b.value);
  return { boxes, xs, ys, page: sheet };
}

/* The first anchor at or above `value`. */
function lowerBound(anchors: readonly Anchor[], value: number) {
  let low = 0;
  let high = anchors.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (anchors[middle].value < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

/* A way to snap one axis: how far to move, whether an edge or a center gave it (edges win ties), and what to draw for it: the target's value for an alignment, the gaps for equal spacing. */
type Candidate = { delta: number; rank: number; kind: "align" | "gap" | "ruling"; at?: number; marks?: SpacingMark[] };

const better = (a: Candidate | null, b: Candidate | null) => (!a ? b : !b ? a : Math.abs(b.delta) < Math.abs(a.delta) - EPSILON || (Math.abs(b.delta - a.delta) <= EPSILON && b.rank < a.rank) ? b : a);

/* The nearest anchor to any of the moving box's three values on one axis. */
function alignOn(anchors: readonly Anchor[], values: readonly { value: number; edge: boolean }[], tolerance: number): Candidate | null {
  let best: Candidate | null = null;
  for (const own of values) {
    for (let index = lowerBound(anchors, own.value - tolerance); index < anchors.length && anchors[index].value <= own.value + tolerance; index += 1) {
      const anchor = anchors[index];
      best = better(best, { delta: anchor.value - own.value, rank: anchor.edge && own.edge ? 0 : 1, kind: "align", at: anchor.value });
    }
  }
  return best;
}

/* Equal spacing along one axis, the box among the targets that share its row (for x) or column (for y): midway between its nearest neighbors on either side, or as far from the nearest one as two neighbors already stand apart. */
function gapOn(axis: "x" | "y", boxes: readonly Box[], box: Box, tolerance: number): Candidate | null {
  const lo = (b: Box) => (axis === "x" ? b.minX : b.minY);
  const hi = (b: Box) => (axis === "x" ? b.maxX : b.maxY);
  const across = (a: Box, b: Box) => (axis === "x" ? Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) : Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX));
  const middleOf = (a: Box, b: Box) => (axis === "x" ? (Math.max(a.minY, b.minY) + Math.min(a.maxY, b.maxY)) / 2 : (Math.max(a.minX, b.minX) + Math.min(a.maxX, b.maxX)) / 2);
  const size = hi(box) - lo(box);
  const row = boxes.filter((other) => across(other, box) > 0);
  const before = row.filter((other) => hi(other) <= lo(box) + tolerance && lo(other) < lo(box));
  const after = row.filter((other) => lo(other) >= hi(box) - tolerance && hi(other) > hi(box));
  const near = before.reduce<Box | null>((best, other) => (!best || hi(other) > hi(best) ? other : best), null);
  const far = after.reduce<Box | null>((best, other) => (!best || lo(other) < lo(best) ? other : best), null);
  const mark = (a: Box, b: Box): SpacingMark => ({ axis, from: hi(a), to: lo(b), at: middleOf(a, b) });
  const moved = (delta: number) => (axis === "x" ? shiftBox(box, delta, 0) : shiftBox(box, 0, delta));
  let best: Candidate | null = null;
  if (near && far && lo(far) - hi(near) >= size) {
    const delta = (hi(near) + lo(far) - size) / 2 - lo(box);
    if (Math.abs(delta) <= tolerance) best = better(best, { delta, rank: 1, kind: "gap", marks: [mark(near, moved(delta)), mark(moved(delta), far)] });
  }
  /* Gaps the row already has: each pair of neighbors next to each other in it that do not overlap along the axis and share some of the cross axis. The box may follow the nearest one before it at such a gap, or come before the nearest one after it. */
  const sorted = [...row].sort((a, b) => lo(a) - lo(b));
  for (let index = 0; index + 1 < sorted.length; index += 1) {
    const a = sorted[index];
    const b = sorted[index + 1];
    const gap = lo(b) - hi(a);
    if (gap <= 0 || across(a, b) <= 0) continue;
    if (near) {
      const delta = hi(near) + gap - lo(box);
      if (Math.abs(delta) <= tolerance) best = better(best, { delta, rank: 1, kind: "gap", marks: [mark(a, b), mark(near, moved(delta))] });
    }
    if (far) {
      const delta = lo(far) - gap - hi(box);
      if (Math.abs(delta) <= tolerance) best = better(best, { delta, rank: 1, kind: "gap", marks: [mark(a, b), mark(moved(delta), far)] });
    }
  }
  return best;
}

/* The page's ruling under the box's top left: the 24-unit lattice on grid, graph, and dots, its rows only on lined, nothing on plain. */
function rulingOn(axis: "x" | "y", ruling: Ruling | null, value: number): Candidate | null {
  if (!ruling || ruling === "plain" || (axis === "x" && ruling === "lined")) return null;
  return { delta: Math.round(value / RULING_PITCH) * RULING_PITCH - value, rank: 2, kind: "ruling" };
}

/* What the chosen alignment draws: a hairline across every box that has an edge or center at the snapped value, from the farthest to the nearest along the other axis, and a small cross at each point that meets it. */
function alignmentDrawing(axis: "x" | "y", anchors: readonly Anchor[], at: number, box: Box, drawing: SnapDrawing) {
  const own: Anchor[] =
    axis === "x"
      ? [
          { value: box.minX, edge: true, box },
          { value: (box.minX + box.maxX) / 2, edge: false, box },
          { value: box.maxX, edge: true, box },
        ]
      : [
          { value: box.minY, edge: true, box },
          { value: (box.minY + box.maxY) / 2, edge: false, box },
          { value: box.maxY, edge: true, box },
        ];
  const met = [...anchors.slice(lowerBound(anchors, at - EPSILON)).filter((anchor) => anchor.value <= at + EPSILON), ...own.filter((anchor) => Math.abs(anchor.value - at) <= EPSILON)];
  if (met.length < 2) return;
  const lows = met.map((anchor) => (axis === "x" ? anchor.box.minY : anchor.box.minX));
  const highs = met.map((anchor) => (axis === "x" ? anchor.box.maxY : anchor.box.maxX));
  drawing.guides.push({ axis, at, from: Math.min(...lows), to: Math.max(...highs) });
  for (const anchor of met) {
    const ends = anchor.edge ? (axis === "x" ? [anchor.box.minY, anchor.box.maxY] : [anchor.box.minX, anchor.box.maxX]) : [axis === "x" ? (anchor.box.minY + anchor.box.maxY) / 2 : (anchor.box.minX + anchor.box.maxX) / 2];
    for (const end of ends) drawing.crosses.push(axis === "x" ? { x: at, y: end } : { x: end, y: at });
  }
}

export type SnapOptions = { objects: boolean; ruling: Ruling | null };
export type SnapResult = { dx: number; dy: number; drawing: SnapDrawing | null };

/* Snap a box being moved, as it stands before snapping; returns the correction to add and what to draw. */
export function snapMove(index: SnapIndex, box: Box, tolerance: number, options: SnapOptions): SnapResult {
  const pick = (axis: "x" | "y") => {
    const anchors = axis === "x" ? index.xs : index.ys;
    const values =
      axis === "x"
        ? [
            { value: box.minX, edge: true },
            { value: (box.minX + box.maxX) / 2, edge: false },
            { value: box.maxX, edge: true },
          ]
        : [
            { value: box.minY, edge: true },
            { value: (box.minY + box.maxY) / 2, edge: false },
            { value: box.maxY, edge: true },
          ];
    /* Objects within reach win over the ruling, which is always within reach and would otherwise hold the box to its lattice for good. */
    const objects = options.objects ? better(alignOn(anchors, values, tolerance), gapOn(axis, index.boxes, box, tolerance)) : null;
    return objects ?? rulingOn(axis, options.ruling, axis === "x" ? box.minX : box.minY);
  };
  const x = pick("x");
  const y = pick("y");
  const dx = x?.delta ?? 0;
  const dy = y?.delta ?? 0;
  const placed = shiftBox(box, dx, dy);
  const drawing: SnapDrawing = { guides: [], crosses: [], marks: [] };
  for (const [axis, chosen] of [["x", x], ["y", y]] as const) {
    if (chosen?.kind === "align" && chosen.at !== undefined) alignmentDrawing(axis, axis === "x" ? index.xs : index.ys, chosen.at, placed, drawing);
    else if (chosen?.kind === "gap" && chosen.marks) drawing.marks.push(...chosen.marks);
  }
  return { dx, dy, drawing: drawing.guides.length || drawing.marks.length ? drawing : null };
}

/* Snap the dragged edges of a box being resized (`x` and `y` name which edge each handle drags, if any); alignment only, no spacing or ruling. Returns how far to move the dragged edges and what to draw. */
export function snapResize(index: SnapIndex, box: Box, edges: { x?: "min" | "max"; y?: "min" | "max" }, tolerance: number): SnapResult {
  const pick = (axis: "x" | "y", edge: "min" | "max" | undefined) => {
    if (!edge) return null;
    const value = axis === "x" ? (edge === "min" ? box.minX : box.maxX) : edge === "min" ? box.minY : box.maxY;
    return alignOn(axis === "x" ? index.xs : index.ys, [{ value, edge: true }], tolerance);
  };
  const x = pick("x", edges.x);
  const y = pick("y", edges.y);
  const dx = x?.delta ?? 0;
  const dy = y?.delta ?? 0;
  const placed: Box = {
    minX: box.minX + (edges.x === "min" ? dx : 0),
    maxX: box.maxX + (edges.x === "max" ? dx : 0),
    minY: box.minY + (edges.y === "min" ? dy : 0),
    maxY: box.maxY + (edges.y === "max" ? dy : 0),
  };
  const drawing: SnapDrawing = { guides: [], crosses: [], marks: [] };
  if (x?.at !== undefined) alignmentDrawing("x", index.xs, x.at, placed, drawing);
  if (y?.at !== undefined) alignmentDrawing("y", index.ys, y.at, placed, drawing);
  return { dx, dy, drawing: drawing.guides.length ? drawing : null };
}
