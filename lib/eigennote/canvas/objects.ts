import { boxAround, boxCenter, normalizeAngle, rotateAbout, turnedCorners, type XY } from "@/lib/eigennote/canvas/geometry";
import { calcBounds, calcName, flipCalc, newCalcId, translateCalc, type CalcObject } from "@/lib/eigennote/canvas/calc";
import { flipImage, imageBounds, imageName, newImageId, translateImage, type ImageObject } from "@/lib/eigennote/canvas/image";
import { flipLatex, latexBounds, latexName, newLatexId, translateLatex, type LatexObject } from "@/lib/eigennote/canvas/latex";
import { flipShape, newShapeId, shapeBounds, translateShape, type ShapeObject } from "@/lib/eigennote/canvas/shapes";
import { flipStroke, newStrokeId, strokeBounds, translateStroke, type Box, type Stroke } from "@/lib/eigennote/canvas/strokes";
import { flipTable, newTableId, tableBounds, tableName, translateTable, type TableObject } from "@/lib/eigennote/canvas/table";
import { flipText, newTextId, textBounds, textName, translateText, type TextObject } from "@/lib/eigennote/canvas/text";
import { shapeOptions } from "@/lib/eigennote/ToolSettings";

/* Everything a page holds, in paint order: pen and marker ink, shapes, text boxes, LaTeX blocks, calculations, tables, and images, as the frontend keeps them all as objects on one Fabric canvas. Each kind brings its bounds, a move, and a mirror; the store, the selection toolbar, and history treat them alike. */

export type BoardObject = Stroke | ShapeObject | TextObject | LatexObject | CalcObject | TableObject | ImageObject;
export type BoardObjectKind = BoardObject["kind"];

export const isInk = (object: BoardObject): object is Stroke => object.kind === "pen" || object.kind === "marker";
export const isShape = (object: BoardObject): object is ShapeObject => object.kind === "shape";
export const isText = (object: BoardObject): object is TextObject => object.kind === "text";
export const isLatex = (object: BoardObject): object is LatexObject => object.kind === "latex";
export const isCalc = (object: BoardObject): object is CalcObject => object.kind === "calc";
export const isTable = (object: BoardObject): object is TableObject => object.kind === "table";
/* Blocks are edited by a double click rather than drawn: text boxes, LaTeX, and calculations. */
export const isBlock = (object: BoardObject): object is TextObject | LatexObject | CalcObject => isText(object) || isLatex(object) || isCalc(object);

/* Degrees clockwise the object is turned about the center of its local bounds; none for most. */
export const rotationOf = (object: BoardObject) => object.rotation ?? 0;

/* The object's own box before it is turned: what the resize handles are measured against. */
export function localBounds(object: BoardObject): Box {
  if (object.kind === "shape") return shapeBounds(object);
  if (object.kind === "text") return textBounds(object);
  if (object.kind === "latex") return latexBounds(object);
  if (object.kind === "calc") return calcBounds(object);
  if (object.kind === "table") return tableBounds(object);
  if (object.kind === "image") return imageBounds(object);
  return strokeBounds(object);
}

export const objectCenter = (object: BoardObject): XY => boxCenter(localBounds(object));

const turnedBoundsCache = new WeakMap<BoardObject, Box>();
/* The box on the page that holds what is painted: the local box, or, for a turned object, the box around its turned corners. */
export function objectBounds(object: BoardObject): Box {
  const local = localBounds(object);
  if (!rotationOf(object)) return local;
  let box = turnedBoundsCache.get(object);
  if (!box) {
    box = boxAround(turnedCorners(local, rotationOf(object)));
    turnedBoundsCache.set(object, box);
  }
  return box;
}

/* A page point as the object sees it, with its turn undone: hit tests run against the unturned geometry. */
export const toLocalPoint = (object: BoardObject, point: XY): XY => (rotationOf(object) ? rotateAbout(point, objectCenter(object), -rotationOf(object)) : point);
/* The page point where one of the object's local points is painted. */
export const toPagePoint = (object: BoardObject, point: XY): XY => (rotationOf(object) ? rotateAbout(point, objectCenter(object), rotationOf(object)) : point);

/* The SVG transform that moves an object by a drag and turns it about its center. */
export function objectTransform(object: BoardObject, dx = 0, dy = 0): string | undefined {
  const rotation = rotationOf(object);
  const parts: string[] = [];
  if (dx || dy) parts.push(`translate(${Math.round(dx * 100) / 100} ${Math.round(dy * 100) / 100})`);
  if (rotation) {
    const center = objectCenter(object);
    parts.push(`rotate(${Math.round(rotation * 100) / 100} ${Math.round(center.x * 100) / 100} ${Math.round(center.y * 100) / 100})`);
  }
  return parts.length ? parts.join(" ") : undefined;
}

/* The object turned to an absolute angle; an angle of none removes the field. */
export function withRotation<T extends BoardObject>(object: T, degrees: number): T {
  const angle = normalizeAngle(degrees);
  if (angle === 0) return object.rotation === undefined ? object : { ...object, rotation: undefined };
  return { ...object, rotation: angle };
}

export function unionBounds(objects: readonly BoardObject[]): Box | null {
  if (objects.length === 0) return null;
  const boxes = objects.map(objectBounds);
  return {
    minX: Math.min(...boxes.map((box) => box.minX)),
    minY: Math.min(...boxes.map((box) => box.minY)),
    maxX: Math.max(...boxes.map((box) => box.maxX)),
    maxY: Math.max(...boxes.map((box) => box.maxY)),
  };
}

export function translateObject<T extends BoardObject>(object: T, dx: number, dy: number): T;
export function translateObject(object: BoardObject, dx: number, dy: number): BoardObject {
  if (object.kind === "shape") return translateShape(object, dx, dy);
  if (object.kind === "text") return translateText(object, dx, dy);
  if (object.kind === "latex") return translateLatex(object, dx, dy);
  if (object.kind === "calc") return translateCalc(object, dx, dy);
  if (object.kind === "table") return translateTable(object, dx, dy);
  if (object.kind === "image") return translateImage(object, dx, dy);
  return translateStroke(object, dx, dy);
}

/* Mirroring a turned object across a line turns it the other way: the kind mirrors its own geometry and moves its center to the mirrored place, which leaves only the angle to negate. */
export function flipObject(object: BoardObject, axis: "horizontal" | "vertical", center: XY): BoardObject {
  const flipped = flipKind(object, axis, center);
  return object.rotation ? withRotation(flipped, -object.rotation) : flipped;
}

function flipKind(object: BoardObject, axis: "horizontal" | "vertical", center: XY): BoardObject {
  if (object.kind === "shape") return flipShape(object, axis, center);
  if (object.kind === "text") return flipText(object, axis, center);
  if (object.kind === "latex") return flipLatex(object, axis, center);
  if (object.kind === "calc") return flipCalc(object, axis, center);
  if (object.kind === "table") return flipTable(object, axis, center);
  if (object.kind === "image") return flipImage(object, axis, center);
  return flipStroke(object, axis, center);
}

/* Whether a flip changes how the object looks, not only where it sits. */
export const mirrors = (object: BoardObject) => isInk(object) || isShape(object) || object.kind === "image";

/* A fresh id in the object's own series, for copies. */
export function newIdFor(object: BoardObject) {
  if (object.kind === "shape") return newShapeId();
  if (object.kind === "text") return newTextId();
  if (object.kind === "latex") return newLatexId();
  if (object.kind === "calc") return newCalcId();
  if (object.kind === "table") return newTableId();
  if (object.kind === "image") return newImageId();
  return newStrokeId();
}

/* Accessible names in paint order: an object's own label, else its kind and ordinal ("Pen stroke 2", "Rectangle 1"), and a text box or equation by what it says. A bound connector is named by its ends, each by its short name ("Arrow from Rectangle 1 to F = ma"), and a caption follows its name. */
export function objectNames(objects: readonly BoardObject[]): string[] {
  const counts = new Map<string, number>();
  const next = (key: string) => {
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    return count;
  };
  /* Each object's full name, and the short one a connector's end is called by: what a block says, a table or a shape by its ordinal. */
  const names = objects.map((object): { full: string; short: string } => {
    if (object.label) return { full: object.label, short: object.label };
    if (isInk(object)) {
      const name = object.kind === "pen" ? `Pen stroke ${next("pen")}` : `Marker stroke ${next("marker")}`;
      return { full: name, short: name };
    }
    if (object.kind === "text") return { full: `Text: ${textName(object)}`, short: textName(object) };
    if (object.kind === "latex") return { full: `Equation: ${latexName(object)}`, short: latexName(object) };
    if (object.kind === "calc") return { full: `Calculation: ${calcName(object)}`, short: calcName(object) };
    if (object.kind === "table") {
      const name = `Table ${next("table")}`;
      return { full: `${name}: ${tableName(object)}`, short: name };
    }
    if (object.kind === "image") return { full: `Image: ${imageName(object)}`, short: imageName(object) };
    const name = `${shapeOptions.find((option) => option.id === object.shape)?.name ?? "Shape"} ${next(object.shape)}`;
    return { full: name, short: name };
  });
  const short = new Map(objects.map((object, index) => [object.id, names[index].short]));
  return objects.map((object, index) => {
    const { full } = names[index];
    if (object.label || object.kind !== "shape" || (object.shape !== "line" && object.shape !== "arrow")) return full;
    const kind = object.shape === "arrow" ? "Arrow" : "Line";
    const from = object.startBinding ? short.get(object.startBinding.id) : undefined;
    const to = object.endBinding ? short.get(object.endBinding.id) : undefined;
    const name = from && to ? `${kind} from ${from} to ${to}` : from ? `${kind} from ${from}` : to ? `${kind} to ${to}` : full;
    const caption = object.caption?.trim().split("\n")[0];
    return caption ? `${name}: ${caption.length > 40 ? `${caption.slice(0, 40)}...` : caption}` : name;
  });
}
