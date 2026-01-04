"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { idleLive, type LiveSource, type LiveState } from "@/components/products/eigennote/BoardInk";
import type { LaserSource } from "@/components/products/eigennote/BoardLaser";
import {
  addObject,
  beginEdit,
  clearSelection,
  endEdit,
  getPageObjects,
  getSelection,
  liveEdit,
  moveSelection,
  selectedOn,
  setSelection,
  withGroups,
} from "@/lib/eigennote/canvas/board";
import { boxFromCorners, eraseFromStroke, objectAt, objectNear, objectsInBox, objectsInLasso } from "@/lib/eigennote/canvas/hitTest";
import { isTypingTarget } from "@/lib/eigennote/canvas/keys";
import type { CalcObject } from "@/lib/eigennote/canvas/calc";
import { isBlock, isCalc, isInk, isLatex, isTable, isText, toLocalPoint, unionBounds, type BoardObject } from "@/lib/eigennote/canvas/objects";
import { beginPan, movePan, scrollerOf, type PanSession } from "@/lib/eigennote/canvas/pan";
import { clampSize, getRuler, nearestQuarterTurn, projectOnto, resizeFromGrip, rulerContains, rulerCursor, rulerEnd, rulerGripAt, rulerSnapLine, setRuler, showRuler, toLocal, toPage } from "@/lib/eigennote/canvas/ruler";
import { constrainEnd, createShape, tooSmall, type ShapeObject } from "@/lib/eigennote/canvas/shapes";
import { createTable, tableCellAt, type TableObject } from "@/lib/eigennote/canvas/table";
import { createText, type TextObject } from "@/lib/eigennote/canvas/text";
import { HANDLE_DIRECTION, handleAt, handleLayout, handleReach, resizeSelection, rotateSelection, selectionFrame, type Frame, type Handle } from "@/lib/eigennote/canvas/transform";
import { shiftBox, SNAP_DISTANCE, snapIndex, snapMove, snapResize, type Ruling, type SnapDrawing, type SnapIndex, type SnapOptions } from "@/lib/eigennote/canvas/snapping";
import { BIND_DISTANCE, bindingOutline, bindTarget, connectorsBoundTo, endAt, isConnector, routeConnector, withEnd, type BindCandidate } from "@/lib/eigennote/canvas/connectors";
import { idleGuides, type BoardBindingOutline, type GuideSource } from "@/components/products/eigennote/BoardGuides";
import type { LatexObject } from "@/lib/eigennote/canvas/latex";
import { StrokeModeler, type ModeledPoint, type RawSample } from "@/lib/eigennote/canvas/strokeModeler";
import {
  appendPoint,
  brushFor,
  createStroke,
  newStrokeId,
  A4_PAGE,
  normalizePressure,
  strokeShape,
  widthAt,
  type Brush,
  type Box,
  type InkPoint,
  type PageBox,
  type Stroke,
} from "@/lib/eigennote/canvas/strokes";
import { getToolSettings, setActiveTool, type EraserSettings, type ToolType } from "@/lib/eigennote/ToolSettings";

/* Pointer input for one board sheet: Pen and Marker through the ported StrokeModeler, Shapes dragged out with a live preview (a line or an arrow binding its ends to what they land on, lib/eigennote/canvas/connectors.ts, and one selected connector dragged by its end handles), the Eraser, Text and LaTeX (a press places a box or asks for an expression, a press on a block selects and drags it, a second press edits it), and Select (click, lasso or box, drag to move, a second press on a block edits it). One pointer at a time: a second finger or a resting palm while a gesture runs is ignored. Positions arrive in client pixels and are mapped into page units through the surface's box, so zoom and a squeezed sheet map exactly. */

type XY = { x: number; y: number };
type InkGesture = {
  kind: "ink";
  pointerId: number;
  brush: Brush;
  modeler: StrokeModeler;
  points: InkPoint[];
  start: InkPoint;
  end: InkPoint;
  straight: boolean;
  anchor: XY;
  predicted: ModeledPoint[];
  /* The ruler edge the stroke began on: it runs straight along it from where it began to where the pointer is projected. */
  snap?: { a: XY; b: XY };
};
type EraseGesture = { kind: "erase"; pointerId: number; last: XY; viaButton: boolean };
/* `rawDx` and `rawDy` are the pointer's travel; `dx` and `dy` that with the snap added. `snap` is indexed once, when the drag starts to move; `mod` is Mod held, which suspends it. */
type MoveSnap = { index: SnapIndex; start: Box; scale: number; options: SnapOptions };
type MoveGesture = { kind: "move"; pointerId: number; origin: XY; dx: number; dy: number; rawDx: number; rawDy: number; moved: boolean; snap: MoveSnap | null; mod: boolean; drawing: SnapDrawing | null };
const moveFrom = (pointerId: number, origin: XY): MoveGesture => ({ kind: "move", pointerId, origin, dx: 0, dy: 0, rawDx: 0, rawDy: 0, moved: false, snap: null, mod: false, drawing: null });
type LassoGesture = { kind: "lasso"; pointerId: number; shape: "freeform" | "rectangle"; points: XY[]; extend: boolean };
/* `pointer` is where the pointer is; `end` is that, snapped while Shift is held. A line or an arrow (`connector`) binds its start to what the press landed on and its end to what the pointer is over (`bound`, with the outline drawn on it), unless Mod is held; `scale` keeps the bind distance the same on screen. */
type ShapeGesture = {
  kind: "shape";
  pointerId: number;
  start: XY;
  pointer: XY;
  end: XY;
  shift: boolean;
  moved: boolean;
  connector: boolean;
  mod: boolean;
  scale: number;
  from: BindCandidate | null;
  bound: BindCandidate | null;
  outline: BoardBindingOutline | null;
};
/* One end of the one selected connector dragged by its handle: the connector as the press found it, replayed onto `snapshot` on every move through the store's open edit, so the drag is one undo step; the end binds to what the pointer is over unless Mod is held. */
type EndpointGesture = {
  kind: "endpoint";
  pointerId: number;
  end: "start" | "end";
  connector: ShapeObject;
  snapshot: readonly BoardObject[];
  grabbed: XY;
  pointer: XY;
  moved: boolean;
  mod: boolean;
  scale: number;
  outline: BoardBindingOutline | null;
};
/* A press that opens an editor when it lifts, so the press has finished moving focus: a text box to type in, a dialog, or a table cell. */
type OpenGesture = { kind: "open"; pointerId: number; open: () => void };
/* The Hand: a drag that scrolls the desk under the sheet. */
type PanGesture = { kind: "pan"; pointerId: number; session: PanSession };
/* The laser pointer: held for as long as the press lasts; the dot and trail live in the sheet's LaserSource. */
type LaserGesture = { kind: "laser"; pointerId: number };
/* A table being sized by a drag; a press that goes nowhere places one at its default size. */
type TableGesture = { kind: "table"; pointerId: number; start: XY; end: XY; moved: boolean };
/* The ruler instrument moved by its body; a press on it that goes nowhere is a tap. */
type RulerMoveGesture = { kind: "ruler-move"; pointerId: number; origin: XY; x: number; y: number; moved: boolean };
/* The ruler resized by an end of a straight edge or the grip of the others; `grab` is how far along the edge from that end or grip the press landed. */
type RulerResizeGesture = { kind: "ruler-resize"; pointerId: number; end: "start" | "end" | "grip"; grab: number };
/* A selection resized from a handle or turned by the turn handle. The objects are replayed from `snapshot` on every move and written through the store's open edit, so the whole gesture is one undo step. */
type TransformGesture = { kind: "transform"; pointerId: number; handle: Handle; frame: Frame; grabbed: XY; pointer: XY; shift: boolean; alt: boolean; snapshot: readonly BoardObject[]; free: readonly BoardObject[]; moved: boolean; snap: SnapIndex | null; scale: number; mod: boolean; drawing: SnapDrawing | null };
type Gesture = InkGesture | EraseGesture | MoveGesture | LassoGesture | ShapeGesture | EndpointGesture | OpenGesture | PanGesture | LaserGesture | TableGesture | RulerMoveGesture | RulerResizeGesture | TransformGesture;

/* The outline drawn on a candidate target, kept while the target stays the same so it fades in once. */
const outlineFor = (candidate: BindCandidate | null, held: BoardBindingOutline | null): BoardBindingOutline | null =>
  !candidate ? null : held?.id === candidate.target.id ? held : { id: candidate.target.id, points: bindingOutline(candidate.target) };

/* What a turn in progress tells the reader: the angle it is at, and where to say so. */
export type TransformReadout = { angle: number; at: XY };

/* The frontend's SmoothBrush predicts about one frame ahead in the fast latency mode. */
const PREDICTION_MS = 16;
/* How long the marker must rest before Straight line: Hold snaps the stroke straight, and how far it may drift meanwhile, in screen pixels. */
const HOLD_MS = 600;
const HOLD_SLOP = 3;
/* Screen pixels: how near a click must land to pick a stroke, and how far a press must travel before it is a drag. */
const PICK_TOLERANCE = 6;
const DRAG_THRESHOLD = 3;
/* Two presses on one text box within this many milliseconds are a double click, for mouse, pen, and touch alike. */
const DOUBLE_TAP_MS = 500;
/* Screen pixels around a ruler's ends and grip that take a press, and show the resize cursor on hover. */
const RULER_REACH = 22;
/* The keys whose press or release a drag answers at once: Shift and Alt shape a resize, Mod (Control or Meta) suspends snapping. */
const MODIFIER_KEYS = ["Shift", "Alt", "Control", "Meta"];

/* The tools that take the pointer from the browser (touch-action none): the ones that act on a press, and the Hand, which pans itself. */
export const DRAWING_TOOLS: readonly ToolType[] = ["pen", "marker", "eraser", "lasso", "shapes", "text", "latex", "table", "images", "laser", "ruler", "hand"];

/* Every sample behind one pointermove; where getCoalescedEvents is missing (older Safari, synthetic events) the event itself. */
function samplesOf(event: PointerEvent): PointerEvent[] {
  if (typeof event.getCoalescedEvents !== "function") return [event];
  try {
    const list = event.getCoalescedEvents();
    return list.length > 1 ? list : [event];
  } catch {
    return [event];
  }
}

/* The erase type filters what the eraser takes: pen or marker ink, whole shapes, or whole blocks (text boxes and LaTeX) for Text. */
const erasable = (object: BoardObject, eraser: EraserSettings) => {
  if (object.locked && !eraser.eraseLocked) return false;
  if (isInk(object)) return eraser.eraseType === object.kind;
  if (isBlock(object)) return eraser.eraseType === "text";
  if (object.kind === "table") return eraser.eraseType === "tables";
  if (object.kind === "image") return eraser.eraseType === "images";
  return eraser.eraseType === "shapes";
};

const liveStroke = (brush: Brush, points: readonly InkPoint[]): Stroke => createStroke(brush, points, "live");

export function useBoardGestures({
  document,
  page,
  box = A4_PAGE,
  paper = "plain",
  tool,
  surface,
  live,
  laser,
  guides,
  onActivate,
  onPickImage,
  onEditText,
  onEditLatex,
  onEditCalc,
  onEditTable,
  onEditCaption,
}: {
  document: string;
  page: string;
  /* The page's own box in page units, which the surface's client box maps onto. */
  box?: PageBox;
  /* The page's ruling, which Snap to ruling snaps a move to. */
  paper?: Ruling;
  tool: ToolType;
  surface: RefObject<SVGSVGElement | null>;
  live: LiveSource;
  laser: LaserSource;
  /* Where the snapping guides are drawn from (BoardGuides.tsx); without it nothing is drawn, though moves still snap. */
  guides?: GuideSource;
  onActivate?: () => void;
  /* Ask for an image to place at a point: the Images tool's press. */
  onPickImage?: (at: XY) => void;
  /* Open a text box for editing: a fresh one the Text tool placed, or one on the page, with the page point a double press landed on so the caret goes there. */
  onEditText?: (text: TextObject, fresh: boolean, at?: XY) => void;
  /* Open the LaTeX dialog: for a new expression at a point, or for a block on the page. */
  onEditLatex?: (request: { at: XY; block?: LatexObject }) => void;
  /* Open the Calculate dialog: for a new calculation at a point, or for one on the page. */
  onEditCalc?: (request: { at: XY; block?: CalcObject }) => void;
  /* Edit one cell of a table in place. */
  onEditTable?: (request: { table: TableObject; row: number; column: number }) => void;
  /* Write a connector's caption in place: a double press on a line or an arrow. */
  onEditCaption?: (connector: ShapeObject) => void;
}) {
  const gesture = useRef<Gesture | null>(null);
  const lastTap = useRef<{ id: string; time: number } | null>(null);
  /* Whether the running gesture began with a finger, so a second finger (a pinch) can take it over. */
  const byTouch = useRef(false);
  /* When the ruler was last tapped, for the double tap. */
  const rulerTap = useRef(0);
  const hover = useRef<XY | null>(null);
  const frame = useRef(0);
  const holdTimer = useRef(0);
  const shiftWatch = useRef<(() => void) | null>(null);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  /* A move or lasso in progress hides the selection toolbar. */
  const [busy, setBusy] = useState(false);
  /* The angle shown beside the turn handle while it is held. */
  const [readout, setReadout] = useState<TransformReadout | null>(null);

  const paint = () => {
    frame.current = 0;
    const current = gesture.current;
    let next: LiveState = idleLive;
    if (current?.kind === "ink") {
      const { brush } = current;
      const points = current.straight ? straightPoints(current) : current.points;
      const tail =
        brush.latencyMode === "fast" && !current.straight && current.predicted.length > 1
          ? { d: `M${points[points.length - 1].x} ${points[points.length - 1].y}${current.predicted.map((point) => `L${point.x} ${point.y}`).join("")}`, width: widthAt(brush, current.end.p) }
          : null;
      next = { ...idleLive, ink: { shape: strokeShape(liveStroke(brush, points)), color: brush.color, opacity: brush.opacity, cap: brush.cap, dash: brush.dash, tail } };
    } else if (current?.kind === "shape" && current.moved) {
      /* A connector is drawn as it will land: bound ends on their targets, an elbow with its corners. */
      const shape = shapeOf(current, "live");
      next = { ...idleLive, shape: current.connector ? routeConnector(shape, (id) => getPageObjects(document, page).find((object) => object.id === id)) : shape };
    } else if (current?.kind === "table" && current.moved) {
      next = { ...idleLive, table: createTable(getToolSettings().table, current.start, current.end, "live") };
    } else if (current?.kind === "lasso" && current.points.length > 1) {
      next = {
        ...idleLive,
        lasso: current.shape === "freeform" ? { kind: "freeform", points: current.points.map((point) => `${point.x},${point.y}`).join(" ") } : { kind: "rectangle", box: boxFromCorners(current.points[0], current.points[current.points.length - 1]) },
      };
    }
    /* The host shows the eraser ring only while the eraser is the tool, so a stale hover never lingers after a switch. */
    if (hover.current) {
      next = { ...next, eraser: { x: hover.current.x, y: hover.current.y, r: getToolSettings().eraser.size * 5 } };
    }
    live.set(next);
    /* The snapping guides and the binding outline follow the gesture on the same frame, never through state. */
    const outline = current?.kind === "shape" || current?.kind === "endpoint" ? current.outline : null;
    guides?.set(current?.kind === "move" || current?.kind === "transform" ? { snap: current.drawing, binding: null } : outline ? { snap: null, binding: outline } : idleGuides);
    if (current?.kind === "move" && current.moved) setDrag({ dx: current.dx, dy: current.dy });
  };
  const schedule = () => {
    if (!frame.current) frame.current = requestAnimationFrame(paint);
  };

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      window.clearTimeout(holdTimer.current);
      shiftWatch.current?.();
      if (gesture.current?.kind === "erase" || gesture.current?.kind === "transform" || gesture.current?.kind === "endpoint") endEdit(document, page);
      gesture.current = null;
      hover.current = null;
      live.set(idleLive);
      guides?.set(idleGuides);
      laser.hide();
    },
    [document, page, live, laser, guides],
  );
  /* Switching away from the laser takes its dot with it, and away from the ruler its resize cursor. */
  useEffect(() => {
    if (tool !== "laser") laser.hide();
    if (tool !== "ruler") delete surface.current?.dataset.rulerCursor;
  }, [tool, laser, surface]);

  const measure = () => {
    const rect = surface.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    return {
      scale: rect.width / box.width,
      at: (clientX: number, clientY: number): XY => ({ x: ((clientX - rect.left) / rect.width) * box.width, y: ((clientY - rect.top) / rect.height) * box.height }),
    };
  };

  /* A second press on the same unlocked block or connector within the double-click time edits it; every press on an object is remembered for the next. */
  const secondTap = (hit: BoardObject, time: number): hit is TextObject | LatexObject | CalcObject | TableObject | ShapeObject => {
    const previous = lastTap.current;
    lastTap.current = { id: hit.id, time };
    const editable = isText(hit)
      ? Boolean(onEditText)
      : isLatex(hit)
        ? Boolean(onEditLatex)
        : isCalc(hit)
          ? Boolean(onEditCalc)
          : isTable(hit)
            ? Boolean(onEditTable)
            : isConnector(hit)
              ? Boolean(onEditCaption)
              : false;
    if (!editable || hit.locked || previous?.id !== hit.id || time - previous.time > DOUBLE_TAP_MS) return false;
    lastTap.current = null;
    return true;
  };
  /* What a second press on `block` at `at` opens: the text box, the dialog, the table cell under the press, or a connector's caption. */
  const opener = (block: TextObject | LatexObject | CalcObject | TableObject | ShapeObject, at: XY) => {
    if (block.kind === "shape") return () => onEditCaption?.(block);
    /* A text box opens with its caret under the press. */
    if (block.kind === "text") return () => onEditText?.(block, false, at);
    if (block.kind === "calc") return () => onEditCalc?.({ at: { x: block.x, y: block.y }, block });
    if (block.kind === "table")
      return () => {
        const cell = tableCellAt(block, toLocalPoint(block, at));
        if (cell) onEditTable?.({ table: block, ...cell });
      };
    return () => onEditLatex?.({ at: { x: block.x, y: block.y }, block });
  };

  const armHold = (current: InkGesture) => {
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => {
      if (gesture.current !== current || current.straight) return;
      current.straight = true;
      schedule();
    }, HOLD_MS);
  };

  const eraseAlong = (a: XY, b: XY) => {
    const { eraser } = getToolSettings();
    const radius = eraser.size * 5;
    const objects = getPageObjects(document, page);
    const next: BoardObject[] = [];
    let changed = false;
    for (const object of objects) {
      if (!erasable(object, eraser)) {
        next.push(object);
      } else if (eraser.entireObject || !isInk(object)) {
        if (objectNear(object, a, b, radius)) changed = true;
        else next.push(object);
      } else {
        const runs = eraseFromStroke(object, a, b, radius);
        if (!runs) {
          next.push(object);
          continue;
        }
        changed = true;
        for (const run of runs) next.push({ ...object, id: newStrokeId(), points: run, label: undefined, rotation: undefined });
      }
    }
    if (changed) liveEdit(document, page, next);
  };

  /* What a connector's end is over now: the target it would bind to (never the one its start is bound to), unless Mod is held. */
  const bindEnd = (current: ShapeGesture) => {
    if (!current.connector) return;
    current.bound = current.mod ? null : bindTarget(getPageObjects(document, page), current.end, BIND_DISTANCE / current.scale, [current.from?.target.id]);
    current.outline = outlineFor(current.bound, current.outline);
  };
  /* Shift pressed or let go mid-drag re-snaps the shape, and Mod suspends or brings back a connector's binding, without waiting for the pointer to move. */
  const watchShift = (current: ShapeGesture) => {
    const onKey = (event: KeyboardEvent) => {
      if (!MODIFIER_KEYS.includes(event.key) || gesture.current !== current) return;
      current.shift = event.shiftKey;
      current.mod = event.ctrlKey || event.metaKey;
      current.end = current.shift ? constrainEnd(getToolSettings().shapes.activeShape, current.start, current.pointer) : current.pointer;
      if (current.moved) bindEnd(current);
      schedule();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    shiftWatch.current = () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      shiftWatch.current = null;
    };
  };

  /* Replay a resize or a turn from its start to where the pointer is, with the modifiers held now: Shift keeps the proportions, Alt resizes about the center or turns freely. */
  const applyTransform = (current: TransformGesture) => {
    let changed: readonly BoardObject[];
    if (current.handle === "rotate") {
      const turned = rotateSelection(current.free, current.frame, current.grabbed, current.pointer, current.alt);
      changed = turned.objects;
      setReadout({ angle: turned.angle, at: current.pointer });
    } else {
      const options = { keepAspect: current.shift, fromCenter: current.alt };
      changed = resizeSelection(current.free, current.frame, current.handle, current.pointer, options);
      /* The dragged edges snap to the other objects: the pointer is moved by what the edge lacks and the resize replayed, so the snapped size is what lands. */
      current.drawing = null;
      const resized = current.snap && !current.mod ? unionBounds(changed) : null;
      if (current.snap && resized) {
        const direction = HANDLE_DIRECTION[current.handle];
        const snapped = snapResize(current.snap, resized, { x: direction.x > 0 ? "max" : direction.x < 0 ? "min" : undefined, y: direction.y > 0 ? "max" : direction.y < 0 ? "min" : undefined }, SNAP_DISTANCE / current.scale);
        if (snapped.dx || snapped.dy) changed = resizeSelection(current.free, current.frame, current.handle, { x: current.pointer.x + snapped.dx, y: current.pointer.y + snapped.dy }, options);
        current.drawing = snapped.drawing;
      }
    }
    const byId = new Map(current.free.map((object, index) => [object.id, changed[index]]));
    liveEdit(document, page, current.snapshot.map((object) => byId.get(object.id) ?? object));
    schedule();
  };
  /* Shift, Alt, or Mod pressed or let go mid-drag applies at once, without waiting for the pointer to move. */
  const watchTransformKeys = (current: TransformGesture) => {
    const onKey = (event: KeyboardEvent) => {
      if (!MODIFIER_KEYS.includes(event.key) || gesture.current !== current) return;
      current.shift = event.shiftKey;
      current.alt = event.altKey;
      current.mod = event.ctrlKey || event.metaKey;
      if (current.moved) applyTransform(current);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    shiftWatch.current = () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      shiftWatch.current = null;
    };
  };

  /* What a move or resize of `ids` must not snap to: the objects themselves and the connectors bound to them, which go along. */
  const carried = (objects: readonly BoardObject[], ids: ReadonlySet<string>) => new Set([...ids, ...connectorsBoundTo(objects, ids)]);
  /* A move snaps once it starts moving: the objects that stay put are indexed then, and each move adds the nearest snap to the pointer's travel (lib/eigennote/canvas/snapping.ts). Neither setting on, or nothing unlocked selected, and it moves freely. */
  const startSnap = (scale: number): MoveSnap | null => {
    const { snapObjects, snapRuling } = getToolSettings().lasso;
    if (!snapObjects && !snapRuling) return null;
    const objects = getPageObjects(document, page);
    const chosen = getSelection(document);
    const moving = chosen?.page === page ? objects.filter((object) => chosen.ids.includes(object.id) && !object.locked) : [];
    const start = unionBounds(moving);
    if (!start) return null;
    return { index: snapIndex(objects, carried(objects, new Set(moving.map((object) => object.id))), box), start, scale, options: { objects: snapObjects, ruling: snapRuling ? paper : null } };
  };
  /* Take the dragged end to the pointer, bound to what it is over unless Mod is held (never the connector itself or the other end's target), and replay it onto the page as the press found it. */
  const applyEndpoint = (current: EndpointGesture) => {
    const other = current.end === "start" ? current.connector.endBinding : current.connector.startBinding;
    const found = current.mod ? null : bindTarget(current.snapshot, current.pointer, BIND_DISTANCE / current.scale, [current.connector.id, other?.id]);
    current.outline = outlineFor(found, current.outline);
    const moved = withEnd(current.connector, current.end, current.pointer, found?.binding ?? null);
    liveEdit(document, page, current.snapshot.map((object) => (object.id === moved.id ? moved : object)));
    schedule();
  };
  /* Mod pressed or let go mid-drag suspends or brings back the binding at once. */
  const watchEndpointKeys = (current: EndpointGesture) => {
    const onKey = (event: KeyboardEvent) => {
      if (!MODIFIER_KEYS.includes(event.key) || gesture.current !== current) return;
      current.mod = event.ctrlKey || event.metaKey;
      if (current.moved) applyEndpoint(current);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    shiftWatch.current = () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      shiftWatch.current = null;
    };
  };
  const applyMove = (current: MoveGesture) => {
    current.dx = current.rawDx;
    current.dy = current.rawDy;
    current.drawing = null;
    if (!current.snap || current.mod) return;
    const snapped = snapMove(current.snap.index, shiftBox(current.snap.start, current.rawDx, current.rawDy), SNAP_DISTANCE / current.snap.scale, current.snap.options);
    current.dx += snapped.dx;
    current.dy += snapped.dy;
    current.drawing = snapped.drawing;
  };
  /* Mod pressed or let go mid-move suspends or brings back the snap at once. */
  const watchMoveKeys = (current: MoveGesture) => {
    const onKey = (event: KeyboardEvent) => {
      if (!MODIFIER_KEYS.includes(event.key) || gesture.current !== current) return;
      current.mod = event.ctrlKey || event.metaKey;
      applyMove(current);
      schedule();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    shiftWatch.current = () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      shiftWatch.current = null;
    };
  };

  const release = () => {
    const current = gesture.current;
    gesture.current = null;
    window.clearTimeout(holdTimer.current);
    shiftWatch.current?.();
    if (current?.kind === "move" || current?.kind === "lasso" || current?.kind === "transform" || current?.kind === "endpoint") setBusy(false);
    if (current?.kind === "transform") setReadout(null);
    setDrag(null);
    schedule();
  };

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (gesture.current) {
      /* A second finger is a pinch, not a second stroke: the first finger's gesture is dropped, and the desk takes the zoom. A pen with a resting palm is not that, so a gesture begun by anything but a finger keeps going. */
      if (byTouch.current && event.pointerType === "touch" && event.pointerId !== gesture.current.pointerId) {
        if (gesture.current.kind === "erase") endEdit(document, page);
        if (gesture.current.kind === "transform" || gesture.current.kind === "endpoint") {
          liveEdit(document, page, gesture.current.snapshot);
          endEdit(document, page);
        }
        release();
      }
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) return;
    /* Presses inside a text box being edited move its caret. */
    if (isTypingTarget(event.target)) return;
    onActivate?.();
    const viaButton = event.pointerType === "pen" && event.button === 5;
    const mode = viaButton ? "eraser" : tool;
    if (!DRAWING_TOOLS.includes(mode)) return;
    const map = measure();
    if (!map) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = map.at(event.clientX, event.clientY);
    const { pointerId } = event;
    byTouch.current = event.pointerType === "touch";

    if (mode === "hand") {
      const container = scrollerOf(event.currentTarget);
      if (container) gesture.current = { kind: "pan", pointerId, session: beginPan(container, pointerId, event.clientX, event.clientY) };
      return;
    }
    if (mode === "laser") {
      gesture.current = { kind: "laser", pointerId };
      laser.press(p);
      return;
    }
    if (mode === "table") {
      /* A press on a table already there selects and moves it, and a second press edits the cell under it; anywhere else a press places a new table, or a drag sizes one. */
      const objects = getPageObjects(document, page);
      const hit = objectAt(objects.filter(isTable), p, PICK_TOLERANCE / map.scale);
      if (!hit) {
        clearSelection(document);
        lastTap.current = null;
        gesture.current = { kind: "table", pointerId, start: p, end: p, moved: false };
      } else if (secondTap(hit, event.timeStamp)) {
        gesture.current = { kind: "open", pointerId, open: opener(hit, p) };
      } else {
        const selection = getSelection(document);
        if (!(selection?.page === page && selection.ids.includes(hit.id))) setSelection(document, { page, ids: withGroups(objects, [hit.id]) });
        gesture.current = moveFrom(pointerId, p);
      }
      return;
    }
    if (mode === "images") {
      /* The chooser opens when the press lifts, so the press has finished moving focus. */
      gesture.current = { kind: "open", pointerId, open: () => onPickImage?.(p) };
      return;
    }
    if (mode === "ruler") {
      const placement = getRuler(document, page);
      /* With no ruler out, a press lays it on the page where it landed. */
      if (!placement.visible) {
        showRuler(document, page, p);
        return;
      }
      const settings = getToolSettings().ruler;
      const reach = RULER_REACH / map.scale;
      const end = settings.fixSize ? null : rulerEnd(placement, settings, p, reach);
      const grip = settings.fixSize || end ? null : rulerGripAt(placement, settings, p, reach);
      if (end) {
        /* Where on the end the press landed, so the edge does not jump to the pointer on the first move. */
        const half = placement.sizes.straight / 2;
        gesture.current = { kind: "ruler-resize", pointerId, end, grab: toLocal(placement, p).x - (end === "end" ? half : -half) };
      } else if (grip !== null) gesture.current = { kind: "ruler-resize", pointerId, end: "grip", grab: grip };
      else if (rulerContains(placement, settings, p)) gesture.current = { kind: "ruler-move", pointerId, origin: p, x: placement.x, y: placement.y, moved: false };
      return;
    }
    if (mode === "pen" || mode === "marker") {
      clearSelection(document);
      const brush = brushFor(mode, getToolSettings());
      const modeler = new StrokeModeler({ springConstant: brush.springConstant });
      const pressure = normalizePressure(event.pressure);
      /* Begun on the edge of a ruler lying on the page, the stroke follows that edge. */
      const snap = rulerSnapLine(document, page, getToolSettings().ruler, p) ?? undefined;
      const origin = snap ? projectOnto(snap, p) : p;
      const first = modeler.start({ x: origin.x, y: origin.y, pressure, t: event.timeStamp });
      const start = { x: first.x, y: first.y, p: pressure };
      const current: InkGesture = { kind: "ink", pointerId, brush, modeler, points: [start], start, end: { ...start }, straight: Boolean(snap) || brush.straightLine === "always", anchor: p, predicted: [], snap };
      gesture.current = current;
      if (brush.straightLine === "hold") armHold(current);
    } else if (mode === "eraser") {
      clearSelection(document);
      beginEdit(document, page);
      gesture.current = { kind: "erase", pointerId, last: p, viaButton };
      hover.current = p;
      eraseAlong(p, p);
    } else if (mode === "shapes") {
      clearSelection(document);
      /* A line or an arrow begun on a box or a block binds its start there, unless Mod is held. */
      const activeShape = getToolSettings().shapes.activeShape;
      const connector = activeShape === "line" || activeShape === "arrow";
      const mod = event.ctrlKey || event.metaKey;
      const from = connector && !mod ? bindTarget(getPageObjects(document, page), p, BIND_DISTANCE / map.scale, []) : null;
      const current: ShapeGesture = { kind: "shape", pointerId, start: p, pointer: p, end: p, shift: event.shiftKey, moved: false, connector, mod, scale: map.scale, from, bound: null, outline: outlineFor(from, null) };
      gesture.current = current;
      watchShift(current);
    } else if (mode === "text" || mode === "latex") {
      /* Only blocks answer the Text and LaTeX tools, so a box or an equation can be placed over ink or inside a shape, as it can in the product. */
      const objects = getPageObjects(document, page);
      const hit = objectAt(objects.filter(isBlock), p, PICK_TOLERANCE / map.scale);
      if (!hit) {
        clearSelection(document);
        lastTap.current = null;
        const open = mode === "text" ? () => onEditText?.(createText(getToolSettings().text, p), true) : () => onEditLatex?.({ at: p });
        gesture.current = { kind: "open", pointerId, open };
      } else if (secondTap(hit, event.timeStamp)) {
        gesture.current = { kind: "open", pointerId, open: opener(hit, p) };
      } else {
        const selection = getSelection(document);
        if (!(selection?.page === page && selection.ids.includes(hit.id))) setSelection(document, { page, ids: withGroups(objects, [hit.id]) });
        gesture.current = moveFrom(pointerId, p);
      }
    } else {
      const objects = getPageObjects(document, page);
      const selection = getSelection(document);
      const current = selection?.page === page ? selection.ids : [];
      const chosen = objects.filter((object) => current.includes(object.id));
      /* One connector selected shows its two end handles in place of the frame: a press on one drags that end. */
      const first = chosen.length === 1 ? chosen[0] : undefined;
      const lone = first && !first.locked && isConnector(first) ? first : null;
      const end = lone ? endAt(lone, p, handleReach(map.scale, event.pointerType !== "mouse")) : null;
      if (lone && end) {
        beginEdit(document, page);
        const endpoint: EndpointGesture = { kind: "endpoint", pointerId, end, connector: lone, snapshot: objects, grabbed: p, pointer: p, moved: false, mod: event.ctrlKey || event.metaKey, scale: map.scale, outline: null };
        gesture.current = endpoint;
        watchEndpointKeys(endpoint);
        lastTap.current = null;
        return;
      }
      /* A press on a handle of the selection resizes or turns it before anything else is picked. */
      const frame = lone ? null : selectionFrame(chosen);
      const handle = frame ? handleAt(frame, p, handleLayout(frame, map.scale, event.pointerType !== "mouse", box)) : null;
      if (frame && handle) {
        const free = objects.filter((object) => current.includes(object.id) && !object.locked);
        beginEdit(document, page);
        /* One upright frame snaps its dragged edges; a turned one resizes freely, and the turn handle never snaps. */
        const snap = handle !== "rotate" && frame.angle === 0 && getToolSettings().lasso.snapObjects ? snapIndex(objects, carried(objects, new Set(free.map((object) => object.id))), box) : null;
        const transform: TransformGesture = { kind: "transform", pointerId, handle, frame, grabbed: p, pointer: p, shift: event.shiftKey, alt: event.altKey, snapshot: objects, free, moved: false, snap, scale: map.scale, mod: event.ctrlKey || event.metaKey, drawing: null };
        gesture.current = transform;
        watchTransformKeys(transform);
        lastTap.current = null;
        schedule();
        return;
      }
      const hit = objectAt(objects, p, PICK_TOLERANCE / map.scale);
      if (hit && !event.shiftKey && secondTap(hit, event.timeStamp)) {
        gesture.current = { kind: "open", pointerId, open: opener(hit, p) };
      } else if (hit) {
        const ids = withGroups(objects, [hit.id]);
        if (event.shiftKey) {
          const all = ids.every((id) => current.includes(id));
          setSelection(document, { page, ids: all ? current.filter((id) => !ids.includes(id)) : [...current, ...ids.filter((id) => !current.includes(id))] });
          event.currentTarget.releasePointerCapture(pointerId);
          return;
        }
        if (!current.includes(hit.id)) setSelection(document, { page, ids });
        gesture.current = moveFrom(pointerId, p);
      } else {
        const around = unionBounds(selectedOn(document, page));
        if (!event.shiftKey && around && p.x >= around.minX && p.x <= around.maxX && p.y >= around.minY && p.y <= around.maxY) {
          gesture.current = moveFrom(pointerId, p);
        } else {
          if (!event.shiftKey) clearSelection(document);
          gesture.current = { kind: "lasso", pointerId, shape: getToolSettings().lasso.type, points: [p], extend: event.shiftKey };
        }
      }
    }
    schedule();
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const current = gesture.current;
    if (!current) {
      /* A mouse or a hovering pen points with the laser before it presses. */
      if (tool === "laser" && event.pointerType !== "touch") {
        const map = measure();
        if (map) laser.hover(map.at(event.clientX, event.clientY));
        return;
      }
      if (tool === "eraser" && event.pointerType !== "touch") {
        const map = measure();
        hover.current = map ? map.at(event.clientX, event.clientY) : null;
        schedule();
      }
      /* Over a ruler's end or grip the pointer says it will resize: the same reach a press uses, written on the surface directly, never through state. */
      if (tool === "ruler" && event.pointerType !== "touch") {
        const map = measure();
        const at = map?.at(event.clientX, event.clientY);
        const cursor = map && at ? rulerCursor(getRuler(document, page), getToolSettings().ruler, at, RULER_REACH / map.scale) : null;
        const node = event.currentTarget;
        if (cursor) node.dataset.rulerCursor = cursor;
        else delete node.dataset.rulerCursor;
      }
      return;
    }
    if (event.pointerId !== current.pointerId || current.kind === "open") return;
    const map = measure();
    if (!map) return;

    if (current.kind === "pan") {
      movePan(current.session, event.clientX, event.clientY);
      return;
    }
    if (current.kind === "laser") {
      laser.move(map.at(event.clientX, event.clientY), getToolSettings().laser.type);
      return;
    }
    if (current.kind === "table") {
      current.end = map.at(event.clientX, event.clientY);
      if (!current.moved && Math.hypot(current.end.x - current.start.x, current.end.y - current.start.y) * map.scale < DRAG_THRESHOLD) return;
      current.moved = true;
      schedule();
      return;
    }
    if (current.kind === "ruler-move") {
      const at = map.at(event.clientX, event.clientY);
      if (!current.moved && Math.hypot(at.x - current.origin.x, at.y - current.origin.y) * map.scale < DRAG_THRESHOLD) return;
      current.moved = true;
      setRuler(document, page, { x: current.x + at.x - current.origin.x, y: current.y + at.y - current.origin.y });
      return;
    }
    if (current.kind === "ruler-resize") {
      /* The other end stays where it is; the one dragged follows the pointer along the edge. A set square or protractor is held by its grip and pivots on its anchor. */
      const placement = getRuler(document, page);
      if (current.end === "grip") {
        const patch = resizeFromGrip(placement, getToolSettings().ruler, map.at(event.clientX, event.clientY), current.grab);
        if (patch) setRuler(document, page, patch);
        return;
      }
      const local = toLocal(placement, map.at(event.clientX, event.clientY));
      const half = placement.sizes.straight / 2;
      const fixed = current.end === "end" ? -half : half;
      const size = clampSize(Math.abs(local.x - current.grab - fixed));
      const center = toPage(placement, { x: fixed + (current.end === "end" ? size / 2 : -size / 2), y: 0 });
      setRuler(document, page, { x: center.x, y: center.y, sizes: { ...placement.sizes, straight: size } });
      return;
    }
    if (current.kind === "transform") {
      const at = map.at(event.clientX, event.clientY);
      if (!current.moved && Math.hypot(at.x - current.grabbed.x, at.y - current.grabbed.y) * map.scale < DRAG_THRESHOLD) return;
      if (!current.moved) setBusy(true);
      current.moved = true;
      current.pointer = at;
      current.shift = event.shiftKey;
      current.alt = event.altKey;
      current.mod = event.ctrlKey || event.metaKey;
      applyTransform(current);
      return;
    }
    if (current.kind === "endpoint") {
      const at = map.at(event.clientX, event.clientY);
      if (!current.moved && Math.hypot(at.x - current.grabbed.x, at.y - current.grabbed.y) * map.scale < DRAG_THRESHOLD) return;
      if (!current.moved) setBusy(true);
      current.moved = true;
      current.pointer = at;
      current.mod = event.ctrlKey || event.metaKey;
      applyEndpoint(current);
      return;
    }
    if (current.kind === "ink") {
      const { brush, modeler } = current;
      for (const sample of samplesOf(event.nativeEvent)) {
        const at = map.at(sample.clientX, sample.clientY);
        const p = current.snap ? projectOnto(current.snap, at) : at;
        const raw: RawSample = { x: p.x, y: p.y, pressure: normalizePressure(sample.pressure), t: sample.timeStamp };
        current.end = { x: raw.x, y: raw.y, p: raw.pressure };
        if (current.straight) continue;
        for (const modeled of modeler.update(raw)) appendPoint(current.points, { x: modeled.x, y: modeled.y, p: modeled.pressure });
      }
      if (brush.straightLine === "hold" && !current.straight && !current.snap && Math.hypot(current.end.x - current.anchor.x, current.end.y - current.anchor.y) * map.scale > HOLD_SLOP) {
        current.anchor = { x: current.end.x, y: current.end.y };
        armHold(current);
      }
      current.predicted = brush.latencyMode === "fast" && !current.straight ? modeler.predict(PREDICTION_MS) : [];
    } else if (current.kind === "erase") {
      for (const sample of samplesOf(event.nativeEvent)) {
        const p = map.at(sample.clientX, sample.clientY);
        eraseAlong(current.last, p);
        current.last = p;
      }
      hover.current = current.last;
    } else if (current.kind === "move") {
      const p = map.at(event.clientX, event.clientY);
      current.rawDx = p.x - current.origin.x;
      current.rawDy = p.y - current.origin.y;
      current.mod = event.ctrlKey || event.metaKey;
      if (!current.moved && Math.hypot(current.rawDx, current.rawDy) * map.scale < DRAG_THRESHOLD) return;
      if (!current.moved) {
        setBusy(true);
        current.snap = startSnap(map.scale);
        watchMoveKeys(current);
      }
      current.moved = true;
      applyMove(current);
    } else if (current.kind === "shape") {
      const p = map.at(event.clientX, event.clientY);
      current.pointer = p;
      current.shift = event.shiftKey;
      current.mod = event.ctrlKey || event.metaKey;
      current.end = event.shiftKey ? constrainEnd(getToolSettings().shapes.activeShape, current.start, p) : p;
      if (!current.moved && tooSmall(current.start, current.end, DRAG_THRESHOLD / map.scale)) return;
      current.moved = true;
      bindEnd(current);
    } else {
      const p = map.at(event.clientX, event.clientY);
      if (current.shape === "rectangle") current.points = [current.points[0], p];
      else {
        const last = current.points[current.points.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) * map.scale < 1) return;
        current.points.push(p);
      }
      if (current.points.length === 2) setBusy(true);
    }
    schedule();
  };

  const onPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const current = gesture.current;
    if (!current || event.pointerId !== current.pointerId) return;
    const map = measure();

    if (current.kind === "ink") {
      let points: InkPoint[];
      if (current.straight) {
        points = straightPoints(current);
      } else {
        /* The release reports no pressure, so the stroke settles with the last pressure the pen gave rather than jumping to the 0.5 fallback. */
        const p = map ? map.at(event.clientX, event.clientY) : current.end;
        for (const modeled of current.modeler.finish({ x: p.x, y: p.y, pressure: current.end.p, t: event.timeStamp })) {
          appendPoint(current.points, { x: modeled.x, y: modeled.y, p: modeled.pressure });
        }
        points = current.points;
      }
      addObject(document, page, createStroke(current.brush, points));
    } else if (current.kind === "erase") {
      endEdit(document, page);
      const { eraser, previousTool } = getToolSettings();
      if (eraser.switchAfter && previousTool && !current.viaButton) setActiveTool(previousTool);
    } else if (current.kind === "move") {
      if (current.moved) moveSelection(document, current.dx, current.dy);
    } else if (current.kind === "shape") {
      /* The finished shape lands selected, as useShapeDrawing sets it active; a tap makes nothing. A connector lands with its ends bound, and the store routes it onto its targets. */
      if (current.moved && !tooSmall(current.start, current.end, map ? DRAG_THRESHOLD / map.scale : 1)) addObject(document, page, shapeOf(current), true);
    } else if (current.kind === "open") {
      current.open();
    } else if (current.kind === "pan") {
      /* Nothing to commit: the desk already moved. */
    } else if (current.kind === "laser") {
      laser.release();
      /* A finger that lifts leaves nothing hovering. */
      if (event.pointerType === "touch") laser.leave();
    } else if (current.kind === "table") {
      /* Selected as it lands, as the product leaves it: the drag's box, or the default size at the press. */
      addObject(document, page, createTable(getToolSettings().table, current.start, current.moved ? current.end : undefined), true);
    } else if (current.kind === "ruler-move") {
      /* A tap turns the ruler to the nearest 45 degrees; a second tap straight after turns it a quarter back. */
      if (!current.moved) {
        const placement = getRuler(document, page);
        const again = event.timeStamp - rulerTap.current < DOUBLE_TAP_MS;
        rulerTap.current = again ? 0 : event.timeStamp;
        setRuler(document, page, { angle: again ? (((placement.angle - 90) % 360) + 360) % 360 : nearestQuarterTurn(placement.angle) });
      }
    } else if (current.kind === "ruler-resize") {
      /* Nothing to commit: the ruler already follows. */
    } else if (current.kind === "transform" || current.kind === "endpoint") {
      /* The objects already stand where the pointer left them; closing the edit makes the whole drag one undoable step. */
      endEdit(document, page);
    } else {
      const { lasso } = getToolSettings();
      const objects = getPageObjects(document, page);
      const candidates = objects.filter((object) => !object.locked || lasso.selectLocked);
      let found: BoardObject[] = [];
      if (current.shape === "freeform") found = objectsInLasso(candidates, current.points, lasso.fullSelectionOnly);
      else if (current.points.length > 1) {
        const rect = boxFromCorners(current.points[0], current.points[current.points.length - 1]);
        if (map && (rect.maxX - rect.minX) * map.scale > 2 && (rect.maxY - rect.minY) * map.scale > 2) found = objectsInBox(candidates, rect, lasso.fullSelectionOnly);
      }
      const ids = withGroups(objects, found.map((object) => object.id));
      const previous = getSelection(document);
      const kept = current.extend && previous?.page === page ? previous.ids : [];
      setSelection(document, { page, ids: [...kept, ...ids.filter((id) => !kept.includes(id))] });
    }
    release();
  };

  /* The browser took the pointer away (a system gesture, a lost capture): drop the stroke or the drag, but keep what the eraser already took, as one step. */
  const onPointerCancel = (event: ReactPointerEvent<SVGSVGElement>) => {
    const current = gesture.current;
    if (!current || event.pointerId !== current.pointerId) return;
    if (current.kind === "erase") endEdit(document, page);
    if (current.kind === "transform" || current.kind === "endpoint") {
      /* A transform the browser took away is put back as it was, leaving no step behind. */
      liveEdit(document, page, current.snapshot);
      endEdit(document, page);
    }
    if (current.kind === "laser") {
      laser.release();
      laser.leave();
    }
    release();
  };

  const onPointerLeave = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (gesture.current) return;
    laser.leave();
    hover.current = null;
    delete event.currentTarget.dataset.rulerCursor;
    schedule();
  };

  return {
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture: onPointerCancel, onPointerLeave },
    drag,
    busy,
    readout,
  };
}

/* The shape a drag makes; a connector carries the bindings its ends found. */
function shapeOf(current: ShapeGesture, id?: string): ShapeObject {
  const shape = createShape(getToolSettings(), current.start, current.end, id);
  if (!current.connector) return shape;
  return { ...shape, ...(current.from ? { startBinding: current.from.binding } : {}), ...(current.bound ? { endBinding: current.bound.binding } : {}) };
}

/* A straight stroke is its two ends at the current pressure; a tap is a single dot. */
function straightPoints(current: InkGesture): InkPoint[] {
  const start = { ...current.start, p: current.end.p };
  if (Math.hypot(current.end.x - start.x, current.end.y - start.y) < 0.25) return [start];
  return [start, current.end];
}
