import { boxCenter, normalizeAngle, rotateAbout, snapTo, toDegrees, type XY } from "@/lib/eigennote/canvas/geometry";
import { localBounds, objectCenter, rotationOf, translateObject, unionBounds, withRotation, type BoardObject } from "@/lib/eigennote/canvas/objects";
import { MIN_CELL_HEIGHT, MIN_CELL_WIDTH, tableHeight, tableWidth } from "@/lib/eigennote/canvas/table";
import { A4_PAGE, maxHalfWidth, type PageBox } from "@/lib/eigennote/canvas/strokes";

/* Resizing and turning what is selected. A single object is handled in its own frame, a box that turns with it; several objects share an upright frame around them all and each is moved, scaled, and turned as a part of it. Every kind answers a resize in its own way, because a drawing, a line of type, and a grid do not stretch alike: ink and shapes are stretched with their line weight kept, a picture is stretched, a table's columns and rows are scaled and its type kept, and text, LaTeX, and calculations are scaled whole (their size changes, never their proportions). Nothing here touches the store: callers hand in the objects as the gesture found them and get the objects as the pointer has them now, so a gesture is replayed from its start on every move and commits as one step. */

export type Frame = { cx: number; cy: number; w: number; h: number; angle: number };
export type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "rotate";

/* Which way each handle points in the frame: -1 toward the left or top, 1 toward the right or bottom. */
export const HANDLE_DIRECTION: Readonly<Record<Exclude<Handle, "rotate">, XY>> = {
  nw: { x: -1, y: -1 },
  n: { x: 0, y: -1 },
  ne: { x: 1, y: -1 },
  e: { x: 1, y: 0 },
  se: { x: 1, y: 1 },
  s: { x: 0, y: 1 },
  sw: { x: -1, y: 1 },
  w: { x: -1, y: 0 },
};

/* The turn handle snaps to this many degrees. */
export const ROTATE_STEP = 15;
/* The least a frame can be shrunk to, in page units, and the font sizes scaled text stays within. */
const MIN_SIZE = 8;
const MIN_FONT = 6;
const MAX_FONT = 400;

const movable = (objects: readonly BoardObject[]) => objects.filter((object) => !object.locked);

/* One object's own turned box. */
export function objectFrame(object: BoardObject): Frame {
  const box = localBounds(object);
  const center = boxCenter(box);
  return { cx: center.x, cy: center.y, w: box.maxX - box.minX, h: box.maxY - box.minY, angle: rotationOf(object) };
}

/* The frame the handles stand on: one unlocked object's own turned box, or the upright box around several. Locked objects stay where they are and take no part, and a selection of only locked objects has no frame. */
export function selectionFrame(selected: readonly BoardObject[]): Frame | null {
  const free = movable(selected);
  if (free.length === 0) return null;
  if (free.length === 1) return objectFrame(free[0]);
  const box = unionBounds(free);
  if (!box) return null;
  const center = boxCenter(box);
  return { cx: center.x, cy: center.y, w: box.maxX - box.minX, h: box.maxY - box.minY, angle: 0 };
}

/* The frame's corners on the page, clockwise from the top left, and the same frame grown by `gap` on every side. */
export function frameCorners(frame: Frame, gap = 0): XY[] {
  const center = { x: frame.cx, y: frame.cy };
  const hw = frame.w / 2 + gap;
  const hh = frame.h / 2 + gap;
  return [
    { x: center.x - hw, y: center.y - hh },
    { x: center.x + hw, y: center.y - hh },
    { x: center.x + hw, y: center.y + hh },
    { x: center.x - hw, y: center.y + hh },
  ].map((corner) => rotateAbout(corner, center, frame.angle));
}

/* Where a handle is painted: on the grown frame, with the turn handle a stem's length beyond the top edge (`side` -1), or beyond the bottom edge (`side` 1) when there is no page above it. */
export function handlePoint(frame: Frame, handle: Handle, gap: number, stem: number, side: -1 | 1 = -1): XY {
  const center = { x: frame.cx, y: frame.cy };
  const local = handle === "rotate" ? { x: 0, y: side * (frame.h / 2 + gap + stem) } : { x: HANDLE_DIRECTION[handle].x * (frame.w / 2 + gap), y: HANDLE_DIRECTION[handle].y * (frame.h / 2 + gap) };
  return rotateAbout({ x: center.x + local.x, y: center.y + local.y }, center, frame.angle);
}

/* Handle geometry in page units, derived from the sheet's scale so the handles keep one size on screen: the gap to the outline, the turn handle's stem and the edge it stands on, the grab radius, the painted size, and which side handles have room to be told apart from the corners. */
export type HandleLayout = { gap: number; stem: number; stemSide: -1 | 1; reach: number; size: number; sidesAcross: boolean; sidesDown: boolean };

const HANDLE_SIZE = 10;
const SIDE_ROOM = 28;

/* How near a press must land to take a handle, in page units: wider for touch and pen. A connector's end handles take the same reach. */
export const handleReach = (scale: number, coarse: boolean) => (coarse ? 18 : 9) / scale;

const onPage = (point: XY, margin: number, page: PageBox) => point.x >= margin && point.y >= margin && point.x <= page.width - margin && point.y <= page.height - margin;

/* `page` is the sheet's own box, A4 portrait by default. */
export function handleLayout(frame: Frame, scale: number, coarse: boolean, page: PageBox = A4_PAGE): HandleLayout {
  const gap = 4 / scale;
  const stem = 26 / scale;
  const size = HANDLE_SIZE / scale;
  /* The sheet clips what falls off the paper, so a turn handle that would stand off the page (an object against the top edge) hangs from the opposite edge instead, where it can still be reached. */
  const stemSide = onPage(handlePoint(frame, "rotate", gap, stem, -1), size / 2, page) || !onPage(handlePoint(frame, "rotate", gap, stem, 1), size / 2, page) ? -1 : 1;
  return {
    gap,
    stem,
    stemSide,
    reach: handleReach(scale, coarse),
    size,
    /* The left and right handles stand clear of the corners once the frame is tall enough, the top and bottom ones once it is wide enough. */
    sidesAcross: frame.h * scale >= SIDE_ROOM,
    sidesDown: frame.w * scale >= SIDE_ROOM,
  };
}

/* The handles on show, in the order they win a tie: the turn handle, the corners, then the sides there is room for. */
export function visibleHandles(layout: HandleLayout): Handle[] {
  return ["rotate", "nw", "ne", "se", "sw", ...(layout.sidesDown ? (["n", "s"] as const) : []), ...(layout.sidesAcross ? (["e", "w"] as const) : [])];
}

/* The handle under a point, if any. */
export function handleAt(frame: Frame, point: XY, layout: HandleLayout): Handle | null {
  for (const handle of visibleHandles(layout)) {
    const at = handlePoint(frame, handle, layout.gap, layout.stem, layout.stemSide);
    if (Math.hypot(point.x - at.x, point.y - at.y) <= layout.reach) return handle;
  }
  return null;
}

/* The CSS cursor direction a handle should show, which turns with the frame: the frame's angle added to the handle's own, folded to the four resize cursors. */
export function handleCursor(frame: Frame, handle: Exclude<Handle, "rotate">): "ns" | "ew" | "nesw" | "nwse" {
  const direction = HANDLE_DIRECTION[handle];
  const angle = normalizeAngle(toDegrees(Math.atan2(direction.y, direction.x)) + frame.angle);
  const folded = ((Math.round(angle / 45) % 4) + 4) % 4;
  return (["ew", "nwse", "ns", "nesw"] as const)[folded];
}

// Per kind

/* Text, LaTeX, and calculations are scaled whole: only their size changes. */
const wholeScaled = (object: BoardObject) => object.kind === "text" || object.kind === "latex" || object.kind === "calc";

/* The scale a whole-scaled object can take so its type stays between the least and greatest readable sizes. */
function scaleRange(object: BoardObject) {
  if (object.kind !== "text" && object.kind !== "latex" && object.kind !== "calc") return { min: 0, max: Infinity };
  return { min: MIN_FONT / object.fontSize, max: MAX_FONT / object.fontSize };
}

/* The smallest box an object can be resized to. */
function minimumSize(object: BoardObject): { w: number; h: number } {
  const box = localBounds(object);
  const w = box.maxX - box.minX;
  const h = box.maxY - box.minY;
  if (wholeScaled(object)) {
    const { min } = scaleRange(object);
    return { w: w * min, h: h * min };
  }
  if (object.kind === "table") {
    const stroke = object.strokeWidth;
    const columns = object.columnWidths.reduce((least, width) => Math.max(least, MIN_CELL_WIDTH / width), 0);
    const rows = object.rowHeights.reduce((least, height) => Math.max(least, MIN_CELL_HEIGHT / height), 0);
    return { w: tableWidth(object) * columns + stroke, h: tableHeight(object) * rows + stroke };
  }
  return { w: MIN_SIZE, h: MIN_SIZE };
}

type Target = { cx: number; cy: number; w: number; h: number };

/* Stretch `value`, measured from `from` within a painted extent whose fixed margin is `pad`, so a line keeps its weight: the margin stays, the rest scales. */
function stretch(value: number, from: number, to: number, pad: number) {
  const inner = from - 2 * pad;
  if (inner < 0.5) return value;
  return value * (Math.max(0, to - 2 * pad) / inner);
}

/* One object resized into the box `to` (its new painted size and center, in its own frame), by the rules of its kind. */
function resizeObject(object: BoardObject, to: Target): BoardObject {
  const box = localBounds(object);
  const w = box.maxX - box.minX;
  const h = box.maxY - box.minY;
  const center = boxCenter(box);
  const size = minimumSize(object);
  const target = { ...to, w: Math.max(size.w, to.w), h: Math.max(size.h, to.h) };
  switch (object.kind) {
    case "pen":
    case "marker": {
      const pad = maxHalfWidth(object);
      const sx = stretch(1, w, target.w, pad);
      const sy = stretch(1, h, target.h, pad);
      return { ...object, points: object.points.map((point) => ({ x: target.cx + (point.x - center.x) * sx, y: target.cy + (point.y - center.y) * sy, p: point.p })) };
    }
    case "shape": {
      const pad = object.width / 2;
      const sx = stretch(1, w, target.w, pad);
      const sy = stretch(1, h, target.h, pad);
      const map = (point: XY): XY => ({ x: target.cx + (point.x - center.x) * sx, y: target.cy + (point.y - center.y) * sy });
      return { ...object, start: map(object.start), end: map(object.end), ...(object.waypoints ? { waypoints: object.waypoints.map(map) } : {}) };
    }
    case "text":
    case "latex":
    case "calc": {
      const range = scaleRange(object);
      const scale = Math.min(range.max, Math.max(range.min, Math.sqrt((target.w / w) * (target.h / h))));
      const width = object.width * scale;
      const height = object.height * scale;
      return { ...object, fontSize: object.fontSize * scale, width, height, x: target.cx - width / 2, y: target.cy - height / 2 };
    }
    case "table": {
      const stroke = object.strokeWidth;
      const fx = (target.w - stroke) / (w - stroke);
      const fy = (target.h - stroke) / (h - stroke);
      const columnWidths = object.columnWidths.map((width) => width * fx);
      const rowHeights = object.rowHeights.map((height) => height * fy);
      const next = { ...object, columnWidths, rowHeights };
      return { ...next, x: target.cx - tableWidth(next) / 2, y: target.cy - tableHeight(next) / 2 };
    }
    case "image":
      return { ...object, width: target.w, height: target.h, x: target.cx - target.w / 2, y: target.cy - target.h / 2 };
  }
}

// Resize

export type ResizeOptions = {
  /* Shift: the box keeps its proportions. Text, LaTeX, and calculations always do. */
  keepAspect: boolean;
  /* Alt: the opposite handle gives way, so the box grows about its center. */
  fromCenter: boolean;
};

/* Replay a resize: the objects as the gesture began, the frame they were selected in, the handle held, and where the pointer is now. Returns the objects resized, in the same order. */
export function resizeSelection(originals: readonly BoardObject[], frame: Frame, handle: Exclude<Handle, "rotate">, pointer: XY, options: ResizeOptions): BoardObject[] {
  const direction = HANDLE_DIRECTION[handle];
  const center = { x: frame.cx, y: frame.cy };
  /* The pointer in the frame's own axes, from its center. */
  const local = rotateAbout(pointer, center, -frame.angle);
  const v = { x: local.x - center.x, y: local.y - center.y };
  const single = originals.length === 1 ? originals[0] : null;
  const least = single ? minimumSize(single) : { w: MIN_SIZE, h: MIN_SIZE };
  const grow = options.fromCenter ? 2 : 1;
  /* The anchor is the opposite edge or corner, or the center. */
  const anchor = options.fromCenter ? { x: 0, y: 0 } : { x: -direction.x * frame.w / 2, y: -direction.y * frame.h / 2 };
  let w = direction.x !== 0 ? Math.max(least.w, grow * direction.x * (v.x - anchor.x)) : frame.w;
  let h = direction.y !== 0 ? Math.max(least.h, grow * direction.y * (v.y - anchor.y)) : frame.h;
  const uniform = options.keepAspect || (single !== null && wholeScaled(single));
  if (uniform) {
    const corner = direction.x !== 0 && direction.y !== 0;
    let scale = corner ? Math.max(w / frame.w, h / frame.h) : direction.x !== 0 ? w / frame.w : h / frame.h;
    if (single) {
      const range = scaleRange(single);
      scale = Math.min(range.max, Math.max(range.min, scale));
      scale = Math.max(scale, least.w / frame.w, least.h / frame.h);
    }
    w = frame.w * scale;
    h = frame.h * scale;
  }
  const offset = options.fromCenter ? { x: 0, y: 0 } : { x: anchor.x + (direction.x * w) / 2, y: anchor.y + (direction.y * h) / 2 };
  const next = rotateAbout({ x: center.x + offset.x, y: center.y + offset.y }, center, frame.angle);

  if (single) return [resizeObject(single, { cx: next.x, cy: next.y, w, h })];
  /* An upright group: each object's center scales about the frame's, and it is stretched along its own axes by the factors those make of its turn. */
  const sx = w / frame.w;
  const sy = h / frame.h;
  return originals.map((object) => {
    const at = objectCenter(object);
    const turn = (rotationOf(object) * Math.PI) / 180;
    const along = Math.hypot(sx * Math.cos(turn), sy * Math.sin(turn));
    const across = Math.hypot(sx * Math.sin(turn), sy * Math.cos(turn));
    const box = localBounds(object);
    return resizeObject(object, { cx: next.x + (at.x - center.x) * sx, cy: next.y + (at.y - center.y) * sy, w: (box.maxX - box.minX) * along, h: (box.maxY - box.minY) * across });
  });
}

/* The keyboard's resize, after Figma's: `by` page units off the right edge ("e", the width) or the bottom edge ("s", the height), in the frame's own axes, so one turned object grows along its own sides. Each kind answers by its own rule, as a drag does: text, LaTeX, and calculations scale whole, so both their sides change. */
export function resizeSelectionBy(originals: readonly BoardObject[], frame: Frame, edge: "e" | "s", by: number): BoardObject[] {
  const center = { x: frame.cx, y: frame.cy };
  const local = edge === "e" ? { x: frame.cx + frame.w / 2 + by, y: frame.cy } : { x: frame.cx, y: frame.cy + frame.h / 2 + by };
  return resizeSelection(originals, frame, edge, rotateAbout(local, center, frame.angle), { keepAspect: false, fromCenter: false });
}

/* How small and how large a keyboard resize can make the frame: the least size its kind allows (one object) or the least frame (several), and the page's own box. */
export function resizeLimits(originals: readonly BoardObject[], page: PageBox = A4_PAGE): { minW: number; minH: number; maxW: number; maxH: number } {
  const least = originals.length === 1 ? minimumSize(originals[0]) : { w: MIN_SIZE, h: MIN_SIZE };
  return { minW: least.w, minH: least.h, maxW: Math.max(least.w, page.width), maxH: Math.max(least.h, page.height) };
}

// Rotate

/* The angle of the pointer about the frame's center, in degrees. */
export const pointerAngle = (frame: Frame, pointer: XY) => toDegrees(Math.atan2(pointer.y - frame.cy, pointer.x - frame.cx));

export type RotateResult = { objects: BoardObject[]; /* The angle shown to the reader: the object's own for one, the turn so far for several. */ angle: number };

/* Replay a turn. `grabbed` is where the pointer pressed the handle and `pointer` where it is now; the turn is the angle between them about the frame's center, snapped to ROTATE_STEP unless `free` (Alt). A single object snaps to an absolute angle, so it lands upright on 0, 15, 30, and so on; several snap the turn itself. */
export function rotateSelection(originals: readonly BoardObject[], frame: Frame, grabbed: XY, pointer: XY, free: boolean): RotateResult {
  const raw = pointerAngle(frame, pointer) - pointerAngle(frame, grabbed);
  const single = originals.length === 1;
  const total = single ? frame.angle + raw : raw;
  const snapped = free ? total : snapTo(total, ROTATE_STEP);
  const turn = single ? snapped - frame.angle : snapped;
  const center = { x: frame.cx, y: frame.cy };
  const objects = originals.map((object) => {
    const at = objectCenter(object);
    const moved = rotateAbout(at, center, turn);
    const placed = moved.x === at.x && moved.y === at.y ? object : translateObject(object, moved.x - at.x, moved.y - at.y);
    return withRotation(placed, rotationOf(object) + turn);
  });
  return { objects, angle: normalizeAngle(snapped) };
}

/* Turn every selected, unlocked object by a fixed number of degrees about the frame's center: the keyboard's way of turning. */
export function turnSelection(objects: readonly BoardObject[], selected: ReadonlySet<string>, degrees: number): BoardObject[] | null {
  const chosen = objects.filter((object) => selected.has(object.id) && !object.locked);
  const frame = selectionFrame(chosen);
  if (!frame) return null;
  const center = { x: frame.cx, y: frame.cy };
  const turned = new Map<string, BoardObject>();
  for (const object of chosen) {
    const at = objectCenter(object);
    const moved = rotateAbout(at, center, degrees);
    turned.set(object.id, withRotation(moved.x === at.x && moved.y === at.y ? object : translateObject(object, moved.x - at.x, moved.y - at.y), rotationOf(object) + degrees));
  }
  return objects.map((object) => turned.get(object.id) ?? object);
}
