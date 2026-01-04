import type { Box } from "@/lib/eigennote/canvas/strokes";

/* Plain plane geometry shared by the canvas engine: angles are degrees clockwise on the page (y grows down, as in SVG), and an object turns about the center of its own unrotated bounds. */

export type XY = { x: number; y: number };

export const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
export const toDegrees = (radians: number) => (radians * 180) / Math.PI;

/* An angle in (-180, 180]; angles within a thousandth of a degree of turned-none read as exactly none. */
export function normalizeAngle(degrees: number) {
  let angle = ((((degrees + 180) % 360) + 360) % 360) - 180;
  if (angle === -180) angle = 180;
  return Math.abs(angle) < 0.001 ? 0 : angle;
}

export const boxCenter = (box: Box): XY => ({ x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 });

/* `point` turned by `degrees` about `center`. */
export function rotateAbout(point: XY, center: XY, degrees: number): XY {
  if (degrees === 0) return point;
  const radians = toRadians(degrees);
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
}

/* The four corners of a box turned about its own center, clockwise from the top left. */
export function turnedCorners(box: Box, degrees: number): XY[] {
  const center = boxCenter(box);
  return [
    { x: box.minX, y: box.minY },
    { x: box.maxX, y: box.minY },
    { x: box.maxX, y: box.maxY },
    { x: box.minX, y: box.maxY },
  ].map((corner) => rotateAbout(corner, center, degrees));
}

/* The axis-aligned box around a set of points. */
export function boxAround(points: readonly XY[]): Box {
  return {
    minX: Math.min(...points.map((point) => point.x)),
    minY: Math.min(...points.map((point) => point.y)),
    maxX: Math.max(...points.map((point) => point.x)),
    maxY: Math.max(...points.map((point) => point.y)),
  };
}

/* The nearest multiple of `step`. */
export const snapTo = (value: number, step: number) => Math.round(value / step) * step;
