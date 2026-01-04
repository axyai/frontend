"use client";

import { useSyncExternalStore } from "react";
import { A4_PAGE, PAGE_HEIGHT, PAGE_WIDTH, type PageBox } from "@/lib/eigennote/canvas/strokes";
import { measurementScale, type MeasurementSystem } from "@/lib/eigennote/Measure";
import type { RulerSettings } from "@/lib/eigennote/ToolSettings";

/* The Ruler as an instrument, after Notewise's: a physical straight edge, set square, or protractor that lies on the page, graduated in the account's unit system, which a pen can draw along. It is not an object on the page, so it is never stored, selected, or undone; it is drag to move, a tap to turn it to the nearest 45 degrees, a double tap to turn it a quarter turn back, the ends of a straight edge or the grip of a set square or protractor to resize it unless its size is fixed, and Escape or its close button to put it away. One lies on each page. Everything here is in page units and degrees; the drawing is BoardRuler.tsx. */

type XY = { x: number; y: number };
export type RulerKind = RulerSettings["type"];

export type RulerPlacement = {
  visible: boolean;
  /* The center of the instrument's box, in page units, and its turn in degrees clockwise. */
  x: number;
  y: number;
  angle: number;
  /* Each kind keeps the size it was last given: the straight edge's length, the set square's long side, the protractor's diameter. */
  sizes: Record<RulerKind, number>;
};

export const defaultSizes: Record<RulerKind, number> = { straight: 560, triangle: 340, protractor: 360 };
export const STRAIGHT_THICKNESS = 96;
export const MIN_SIZE = 160;
export const MAX_SIZE = 1000;
export const SNAP_DISTANCE = 16;

const initial: RulerPlacement = { visible: false, x: PAGE_WIDTH / 2, y: PAGE_HEIGHT / 3, angle: 0, sizes: defaultSizes };

const placements = new Map<string, RulerPlacement>();
const listeners = new Map<string, Set<() => void>>();
const keyOf = (document: string, page: string) => `${document}\u0000${page}`;
const read = (document: string, page: string) => placements.get(keyOf(document, page)) ?? initial;

export const getRuler = read;

export function setRuler(document: string, page: string, patch: Partial<RulerPlacement>) {
  const key = keyOf(document, page);
  placements.set(key, { ...read(document, page), ...patch });
  listeners.get(key)?.forEach((listener) => listener());
}

export function useRuler(document: string, page: string): RulerPlacement {
  return useSyncExternalStore(
    (listener) => {
      const key = keyOf(document, page);
      let group = listeners.get(key);
      if (!group) {
        group = new Set();
        listeners.set(key, group);
      }
      group.add(listener);
      return () => {
        group.delete(listener);
      };
    },
    () => read(document, page),
    () => initial,
  );
}

/* Lay the ruler on the page, at a point if it is brought in by a press, in its last place otherwise, and the first time a third of the way down the middle of the page's own box. */
export function showRuler(document: string, page: string, at?: XY, box: PageBox = A4_PAGE) {
  if (at) setRuler(document, page, { visible: true, x: at.x, y: at.y });
  else if (!placements.has(keyOf(document, page))) setRuler(document, page, { visible: true, x: box.width / 2, y: box.height / 3 });
  else setRuler(document, page, { visible: true });
}

/* A page that shrinks or turns puts a ruler that would now stand off it back on it: its center is brought inside the page's box. */
export function keepRulerOnPage(document: string, page: string, box: PageBox) {
  if (!placements.has(keyOf(document, page))) return;
  const placement = read(document, page);
  const x = Math.min(Math.max(placement.x, 0), box.width);
  const y = Math.min(Math.max(placement.y, 0), box.height);
  if (x !== placement.x || y !== placement.y) setRuler(document, page, { x, y });
}
export const hideRuler = (document: string, page: string) => {
  if (read(document, page).visible) setRuler(document, page, { visible: false });
};

export const clampSize = (size: number) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, size));

// Shape

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const TAN_60 = Math.tan(rad(60));

/* The triangle's two legs from the right angle at the origin of its own box: along the base and up the side. */
export function triangleLegs(variant: RulerSettings["triangle"], size: number) {
  if (variant === "45") return { base: size, height: size };
  if (variant === "30-60") return { base: size, height: size / TAN_60 };
  return { base: size / TAN_60, height: size };
}

/* An edge a pen can follow, in the instrument's own coordinates (its center at the origin), and the way into the instrument from it. */
export type RulerEdge = { a: XY; b: XY; inward: XY };

export type RulerShape = {
  /* The silhouette as an SVG path, in local coordinates. */
  body: string;
  /* Half the box, for the close button and the resize ends. */
  halfWidth: number;
  halfHeight: number;
  edges: RulerEdge[];
};

export function rulerShape(settings: RulerSettings, sizes: Record<RulerKind, number>): RulerShape {
  const size = sizes[settings.type];
  if (settings.type === "straight") {
    const hw = size / 2;
    const hh = STRAIGHT_THICKNESS / 2;
    return {
      body: `M${-hw} ${-hh}H${hw}V${hh}H${-hw}Z`,
      halfWidth: hw,
      halfHeight: hh,
      edges: [
        { a: { x: -hw, y: -hh }, b: { x: hw, y: -hh }, inward: { x: 0, y: 1 } },
        { a: { x: hw, y: hh }, b: { x: -hw, y: hh }, inward: { x: 0, y: -1 } },
      ],
    };
  }
  if (settings.type === "triangle") {
    const { base, height } = triangleLegs(settings.triangle, size);
    const left = -base / 2;
    const right = base / 2;
    const top = -height / 2;
    const bottom = height / 2;
    const corner = { x: left, y: bottom };
    const foot = { x: right, y: bottom };
    const apex = { x: left, y: top };
    const hypotenuse = { x: foot.x - apex.x, y: foot.y - apex.y };
    const length = Math.hypot(hypotenuse.x, hypotenuse.y);
    return {
      body: `M${corner.x} ${corner.y}L${foot.x} ${foot.y}L${apex.x} ${apex.y}Z`,
      halfWidth: base / 2,
      halfHeight: height / 2,
      edges: [
        { a: corner, b: foot, inward: { x: 0, y: -1 } },
        { a: corner, b: apex, inward: { x: 1, y: 0 } },
        { a: foot, b: apex, inward: { x: -hypotenuse.y / length, y: hypotenuse.x / length } },
      ],
    };
  }
  const r = size / 2;
  if (settings.protractor === "360") {
    return {
      body: `M${-r} 0A${r} ${r} 0 1 0 ${r} 0A${r} ${r} 0 1 0 ${-r} 0Z`,
      halfWidth: r,
      halfHeight: r,
      edges: [
        { a: { x: -r, y: 0 }, b: { x: r, y: 0 }, inward: { x: 0, y: -1 } },
        { a: { x: 0, y: -r }, b: { x: 0, y: r }, inward: { x: 1, y: 0 } },
      ],
    };
  }
  /* A half disc, its flat edge along the bottom of its box. */
  const y = r / 2;
  return {
    body: `M${-r} ${y}A${r} ${r} 0 0 1 ${r} ${y}Z`,
    halfWidth: r,
    halfHeight: r / 2,
    edges: [{ a: { x: -r, y }, b: { x: r, y }, inward: { x: 0, y: -1 } }],
  };
}

// Placement

export function toPage(placement: RulerPlacement, local: XY): XY {
  const angle = rad(placement.angle);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: placement.x + local.x * cos - local.y * sin, y: placement.y + local.x * sin + local.y * cos };
}
export function toLocal(placement: RulerPlacement, page: XY): XY {
  const angle = rad(-placement.angle);
  const dx = page.x - placement.x;
  const dy = page.y - placement.y;
  return { x: dx * Math.cos(angle) - dy * Math.sin(angle), y: dx * Math.sin(angle) + dy * Math.cos(angle) };
}

function inPolygon(point: XY, polygon: readonly XY[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/* Whether a press on the page lands on the instrument's body. */
export function rulerContains(placement: RulerPlacement, settings: RulerSettings, page: XY) {
  const local = toLocal(placement, page);
  const shape = rulerShape(settings, placement.sizes);
  if (settings.type === "straight") return Math.abs(local.x) <= shape.halfWidth && Math.abs(local.y) <= shape.halfHeight;
  if (settings.type === "triangle") {
    const [corner, foot, apex] = [shape.edges[0].a, shape.edges[0].b, shape.edges[1].b];
    return inPolygon(local, [corner, foot, apex]);
  }
  const r = shape.halfWidth;
  if (settings.protractor === "360") return Math.hypot(local.x, local.y) <= r;
  return local.y <= r / 2 && Math.hypot(local.x, local.y - r / 2) <= r;
}

/* Which end of a straight edge a press is on, within a handle's reach, or null. */
export function rulerEnd(placement: RulerPlacement, settings: RulerSettings, page: XY, reach: number): "start" | "end" | null {
  if (settings.type !== "straight") return null;
  const local = toLocal(placement, page);
  const shape = rulerShape(settings, placement.sizes);
  if (Math.abs(local.y) > shape.halfHeight) return null;
  if (shape.halfWidth - local.x <= reach && local.x <= shape.halfWidth) return "end";
  if (local.x + shape.halfWidth <= reach && local.x >= -shape.halfWidth) return "start";
  return null;
}

/* The grip that resizes a set square or a protractor, in the instrument's own coordinates: `at` is where it is held, `anchor` the point that stays put on the page while it is dragged. The set square is held at the foot of its base and pivots on its right angle; the protractor is held at the right end of its flat edge and pivots on the left. A straight edge has its two ends instead (rulerEnd). */
export function rulerGrip(settings: RulerSettings, sizes: Record<RulerKind, number>): { at: XY; anchor: XY } | null {
  if (settings.type === "straight") return null;
  const size = sizes[settings.type];
  if (settings.type === "triangle") {
    const { base, height } = triangleLegs(settings.triangle, size);
    return { at: { x: base / 2, y: height / 2 }, anchor: { x: -base / 2, y: height / 2 } };
  }
  const r = size / 2;
  const flat = settings.protractor === "180" ? r / 2 : 0;
  return { at: { x: r, y: flat }, anchor: { x: -r, y: flat } };
}

/* Where the one grip of a set square or protractor is drawn, a little inside the instrument so it stays on its body; a press is measured against this same point. */
function gripMark(settings: RulerSettings, at: XY): XY {
  return settings.type === "triangle" ? { x: at.x - 24, y: at.y - 8 } : { x: at.x - 14, y: at.y - 8 };
}

/* Where the grips are drawn: both ends of a straight edge, and the one grip of the others. */
export function rulerGripMarks(settings: RulerSettings, sizes: Record<RulerKind, number>): XY[] {
  if (settings.type === "straight") {
    const half = sizes.straight / 2;
    return [{ x: -half + 8, y: 0 }, { x: half - 8, y: 0 }];
  }
  const grip = rulerGrip(settings, sizes);
  return grip ? [gripMark(settings, grip.at)] : [];
}

/* A press on the drawn grip, within its reach: how far along the base from the grip's own point it landed, so a drag keeps that offset rather than jumping; null when the press missed. */
export function rulerGripAt(placement: RulerPlacement, settings: RulerSettings, page: XY, reach: number): number | null {
  const grip = rulerGrip(settings, placement.sizes);
  if (!grip) return null;
  const local = toLocal(placement, page);
  const mark = gripMark(settings, grip.at);
  return Math.hypot(local.x - mark.x, local.y - mark.y) <= reach ? local.x - grip.at.x : null;
}

/* The placement with the set square or protractor resized so its grip follows a page point along its base (less `grab`, where on the grip the press landed), its anchor held still: the other half of rulerGrip. */
export function resizeFromGrip(placement: RulerPlacement, settings: RulerSettings, page: XY, grab = 0): Partial<RulerPlacement> | null {
  const grip = rulerGrip(settings, placement.sizes);
  if (!grip) return null;
  const local = toLocal(placement, page);
  const span = local.x - grab - grip.anchor.x;
  const type = settings.type as "triangle" | "protractor";
  /* The set square's size is its long side, which is the base unless the 60-30 square stands on its short one. */
  const size = clampSize(type === "triangle" && settings.triangle === "60-30" ? span * TAN_60 : span);
  const sizes = { ...placement.sizes, [type]: size };
  const next = rulerGrip(settings, sizes);
  if (!next) return null;
  const held = toPage(placement, grip.anchor);
  const turn = rad(placement.angle);
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return { x: held.x - (next.anchor.x * cos - next.anchor.y * sin), y: held.y - (next.anchor.x * sin + next.anchor.y * cos), sizes };
}

/* The resize cursor a hover over a grip asks for (the straight edge's ends, the others' one grip), turned with the instrument as the selection handles' are, or null away from them and whenever the size is fixed. Every grip resizes along the instrument's own base. */
export function rulerCursor(placement: RulerPlacement, settings: RulerSettings, page: XY, reach: number): "ns" | "ew" | "nesw" | "nwse" | null {
  if (!placement.visible || settings.fixSize) return null;
  if (!rulerEnd(placement, settings, page, reach) && rulerGripAt(placement, settings, page, reach) === null) return null;
  const folded = ((Math.round(placement.angle / 45) % 4) + 4) % 4;
  return (["ew", "nwse", "ns", "nesw"] as const)[folded];
}

/* The nearest of the nearest 45 degrees to a turn. */
export const nearestQuarterTurn = (angle: number) => ((Math.round(angle / 45) * 45) % 360 + 360) % 360;

/* The edge a pen starting at this point should follow, as a line through two page points, if the ruler lies there and snapping is on. */
export function rulerSnapLine(document: string, page: string, settings: RulerSettings, at: XY): { a: XY; b: XY } | null {
  const placement = read(document, page);
  if (!placement.visible || !settings.snap) return null;
  const shape = rulerShape(settings, placement.sizes);
  let best: { a: XY; b: XY; distance: number } | null = null;
  for (const edge of shape.edges) {
    const a = toPage(placement, edge.a);
    const b = toPage(placement, edge.b);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.y - a.y) * dy) / length));
    const distance = Math.hypot(at.x - (a.x + t * dx), at.y - (a.y + t * dy));
    if (distance <= SNAP_DISTANCE && (!best || distance < best.distance)) best = { a, b, distance };
  }
  return best && { a: best.a, b: best.b };
}

/* A point projected onto the infinite line through a and b. */
export function projectOnto(line: { a: XY; b: XY }, point: XY): XY {
  const dx = line.b.x - line.a.x;
  const dy = line.b.y - line.a.y;
  const length = dx * dx + dy * dy || 1;
  const t = ((point.x - line.a.x) * dx + (point.y - line.a.y) * dy) / length;
  return { x: line.a.x + t * dx, y: line.a.y + t * dy };
}

// Graduations

export type Graduations = {
  /* One path of every tick, in local coordinates. */
  ticks: string;
  /* The labeled ones, at the foot of a major tick. */
  labels: { x: number; y: number; text: string; angle: number }[];
};

const TICK = { minor: 8, mid: 14, major: 22 };
const LABEL_OFFSET = 32;

const fmt = (value: number) => String(Math.round(value * 100) / 100);

/* Ticks along one straight edge from a, every `minor` units, each pointing inward; labels at the major ones. The first tick is at a. */
export function edgeGraduations(edge: RulerEdge, system: MeasurementSystem): Graduations {
  const scale = measurementScale(system);
  const dx = edge.b.x - edge.a.x;
  const dy = edge.b.y - edge.a.y;
  const length = Math.hypot(dx, dy);
  const ux = dx / length;
  const uy = dy / length;
  /* Numbers read along their edge, so on the far edge of a straight ruler they sit upside down, as on the real thing. */
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const count = Math.floor(length / scale.minor + 1e-6);
  let ticks = "";
  const labels: Graduations["labels"] = [];
  for (let index = 0; index <= count; index += 1) {
    const major = index % scale.major === 0;
    const mid = !major && index % scale.mid === 0;
    const size = major ? TICK.major : mid ? TICK.mid : TICK.minor;
    const x = edge.a.x + ux * index * scale.minor;
    const y = edge.a.y + uy * index * scale.minor;
    ticks += `M${fmt(x)} ${fmt(y)}L${fmt(x + edge.inward.x * size)} ${fmt(y + edge.inward.y * size)}`;
    if (major && index > 0) labels.push({ x: x + edge.inward.x * LABEL_OFFSET, y: y + edge.inward.y * LABEL_OFFSET, text: fmt((index * scale.minor) / scale.perUnit), angle });
  }
  return { ticks, labels };
}

/* Degree ticks around a protractor's rim, counterclockwise from the right of the flat edge, with a number every ten. */
export function protractorGraduations(radius: number, span: 180 | 360, flatY: number): Graduations {
  let ticks = "";
  const labels: Graduations["labels"] = [];
  for (let degree = 0; degree <= span; degree += 1) {
    if (span === 360 && degree === 360) break;
    const major = degree % 10 === 0;
    const mid = !major && degree % 5 === 0;
    const size = major ? TICK.major : mid ? TICK.mid : 6;
    const a = rad(degree);
    const cos = Math.cos(a);
    const sin = -Math.sin(a);
    ticks += `M${fmt(cos * radius)} ${fmt(flatY + sin * radius)}L${fmt(cos * (radius - size))} ${fmt(flatY + sin * (radius - size))}`;
    if (major) labels.push({ x: cos * (radius - LABEL_OFFSET), y: flatY + sin * (radius - LABEL_OFFSET), text: String(degree), angle: 90 - degree });
  }
  return { ticks, labels };
}
