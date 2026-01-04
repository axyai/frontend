import { compileFormula, evaluateFormula, FormulaError, formulaTex, nameTex, type Scope } from "../artifacts/Formula";
import type { GraphItem, GraphView } from "./PanelContent";

/* The Graph panel's reading of its lines and its numerics, on the same safe evaluator the answer artifacts use (lib/axya/artifacts/Formula.ts: parsed and compiled to closures, never eval). A line is read the way it is typed:
 * - `a = 2` names a constant (a slider when it has a range), and `k = 2a` one made from others, in any order;
 * - `y = sin(a x)` or just `sin(a x)` is a curve y = f(x), and `x = 3` a vertical line (`x = y^2` a curve sideways);
 * - `(cos(t), sin(t))` is a parametric curve over t, from `from` to `to` (0 to 2 pi unless set);
 * - `(1, 2)` is a point, and a line with no variable at all (`2^10`) shows its value.
 * Roots, intersections, and extrema are found numerically: sampled across the view, then refined by bisection (a sign change) or golden-section search (a turn), and a sign change across a pole is never reported as a root. No React. */

export type GraphLine =
  | { kind: "empty" }
  | { kind: "constant"; name: string; value: number }
  | { kind: "function"; f: (x: number) => number; from?: number; to?: number }
  | { kind: "vertical"; x: number }
  | { kind: "sideways"; g: (y: number) => number }
  | { kind: "parametric"; fx: (t: number) => number; fy: (t: number) => number; from: number; to: number }
  | { kind: "point"; x: number; y: number }
  | { kind: "value"; value: number }
  | { kind: "error"; message: string };

const NAME = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([\s\S]+)$/;
const RESERVED = new Set(["x", "y", "t", "pi", "e", "tau"]);

/* Splits "(a, b)" at its one top-level comma, or returns null. */
export function splitPair(text: string): [string, string] | null {
  const body = text.trim();
  if (!body.startsWith("(") || !body.endsWith(")")) return null;
  const inner = body.slice(1, -1);
  let depth = 0;
  let comma = -1;
  for (let i = 0; i < inner.length; i += 1) {
    const c = inner[i];
    if (c === "(") depth += 1;
    else if (c === ")") {
      depth -= 1;
      if (depth < 0) return null;
    } else if (c === "," && depth === 0) {
      if (comma >= 0) return null;
      comma = i;
    }
  }
  if (comma < 0 || depth !== 0) return null;
  return [inner.slice(0, comma), inner.slice(comma + 1)];
}

/* Spaces between names multiply in mathematics ("a x"); the evaluator takes them as a product when the space separates two factors. */
const implicit = (source: string) => source.replace(/([A-Za-z0-9_)])\s+(?=[A-Za-z_0-9])/g, "$1*");

/* The evaluator's sentence, worded for a graph, where a constant is a line of its own rather than an entry under "constants". */
const sentence = (problem: unknown) =>
  (problem instanceof FormulaError || problem instanceof Error ? problem.message : "This line could not be read.").replace(/,? or define it under constants\.|\s*Define it under constants\./, (found) => (found.startsWith(",") || found.startsWith(" or") ? ', or name it on a line of its own, such as "a = 1".' : ' Name it on a line of its own, such as "a = 1".'));

/* The names a formula mentions that it may use: tried against the variables in turn, so "x" alone is a curve and nothing at all is a value. */
function compileOver(source: string, variables: string[], scope: Scope) {
  return compileFormula(implicit(source), variables, scope);
}

function usesVariable(source: string, variable: string, scope: Scope): boolean {
  try {
    compileOver(source, [], scope);
    return false;
  } catch {
    try {
      compileOver(source, [variable], scope);
      return true;
    } catch {
      return false;
    }
  }
}

/* The constants the lines define, read in as many passes as it takes for each to find the ones it uses, so their order does not matter. */
export function graphScope(items: readonly GraphItem[]): { scope: Record<string, number>; errors: Map<string, string> } {
  const scope: Record<string, number> = {};
  const pending = new Map<string, { name: string; source: string }>();
  for (const item of items) {
    const match = NAME.exec(item.text);
    if (!match || RESERVED.has(match[1]) || match[1] === "r") continue;
    pending.set(item.id, { name: match[1], source: match[2] });
  }
  const errors = new Map<string, string>();
  let progress = true;
  while (pending.size && progress) {
    progress = false;
    for (const [id, entry] of pending) {
      try {
        const value = evaluateFormula(implicit(entry.source), scope);
        if (!Number.isFinite(value)) throw new Error(`${entry.name} is not a finite number.`);
        scope[entry.name] = value;
        pending.delete(id);
        progress = true;
      } catch (problem) {
        errors.set(id, sentence(problem));
      }
    }
  }
  for (const id of [...errors.keys()]) if (!pending.has(id)) errors.delete(id);
  return { scope, errors };
}

/* One line as the plot draws it, reading the constants of `scope`. */
export function readGraphLine(item: GraphItem, scope: Scope, scopeError?: string): GraphLine {
  const text = item.text.trim();
  if (!text) return { kind: "empty" };
  if (/[<>≤≥]/.test(text)) return { kind: "error", message: "Inequalities are not drawn; write the boundary as y = ... instead." };
  try {
    const named = NAME.exec(text);
    if (named && !RESERVED.has(named[1])) {
      if (scopeError) return { kind: "error", message: scopeError };
      return { kind: "constant", name: named[1], value: scope[named[1]] ?? evaluateFormula(implicit(named[2]), scope) };
    }
    if (named && named[1] === "y") {
      const f = compileOver(named[2], ["x"], scope);
      return { kind: "function", f: (x) => f(x), from: item.from, to: item.to };
    }
    if (named && named[1] === "x") {
      if (usesVariable(named[2], "y", scope)) {
        const g = compileOver(named[2], ["y"], scope);
        return { kind: "sideways", g: (y) => g(y) };
      }
      return { kind: "vertical", x: evaluateFormula(implicit(named[2]), scope) };
    }
    if (named) return { kind: "error", message: `${named[1]} is a variable here; name a constant with another letter.` };
    const pair = splitPair(text);
    if (pair) {
      const [left, right] = pair;
      if (usesVariable(left, "t", scope) || usesVariable(right, "t", scope)) {
        const fx = compileOver(left, ["t"], scope);
        const fy = compileOver(right, ["t"], scope);
        const from = Number.isFinite(item.from) ? (item.from as number) : 0;
        const to = Number.isFinite(item.to) ? (item.to as number) : 2 * Math.PI;
        return { kind: "parametric", fx: (t) => fx(t), fy: (t) => fy(t), from: Math.min(from, to), to: Math.max(from, to) };
      }
      return { kind: "point", x: evaluateFormula(implicit(left), scope), y: evaluateFormula(implicit(right), scope) };
    }
    try {
      return { kind: "value", value: evaluateFormula(implicit(text), scope) };
    } catch {
      const f = compileOver(text, ["x"], scope);
      return { kind: "function", f: (x) => f(x), from: item.from, to: item.to };
    }
  } catch (problem) {
    return { kind: "error", message: sentence(problem) };
  }
}

/* A line typeset as LaTeX, read the way readGraphLine reads it (a name and its formula, a pair, or a formula), or null when it cannot be read and is shown as typed. */
export function graphLineTex(text: string): string | null {
  const body = text.trim();
  if (!body || /[<>≤≥]/.test(body)) return null;
  try {
    const named = NAME.exec(body);
    if (named) return `${nameTex(named[1])} = ${formulaTex(implicit(named[2]))}`;
    const pair = splitPair(body);
    if (pair) return `\\left(${formulaTex(implicit(pair[0]))}, ${formulaTex(implicit(pair[1]))}\\right)`;
    return formulaTex(implicit(body));
  } catch {
    return null;
  }
}

/* Every line of a graph, read once, with the constants they define. */
export function readGraph(items: readonly GraphItem[]): { lines: GraphLine[]; scope: Record<string, number> } {
  const { scope, errors } = graphScope(items);
  return { lines: items.map((item) => readGraphLine(item, scope, errors.get(item.id))), scope };
}

/* ---------- Numerics ---------- */

export type GraphPoint = { x: number; y: number };
export type GraphTurn = GraphPoint & { kind: "max" | "min" };

const SAMPLES = 1200;

function bisect(f: (x: number) => number, a: number, b: number) {
  let fa = f(a);
  for (let i = 0; i < 80; i += 1) {
    const mid = (a + b) / 2;
    const fm = f(mid);
    if (fm === 0) return mid;
    if (Math.sign(fm) === Math.sign(fa)) {
      a = mid;
      fa = fm;
    } else b = mid;
    if (Math.abs(b - a) < 1e-13 * Math.max(1, Math.abs(a))) break;
  }
  return (a + b) / 2;
}

/* Merges points closer than a small fraction of the span, keeping the first. */
function distinct<T extends GraphPoint>(points: T[], span: number): T[] {
  const kept: T[] = [];
  for (const point of points.sort((p, q) => p.x - q.x)) if (!kept.length || Math.abs(point.x - kept[kept.length - 1].x) > span * 1e-6) kept.push(point);
  return kept;
}

/* Where f crosses zero between a and b: each sign change between samples refined by bisection, kept only when f is near zero there (so a pole, where f leaps from -∞ to +∞, is not a root), plus samples that are zero exactly. */
export function findRoots(f: (x: number) => number, a: number, b: number, samples = SAMPLES): GraphPoint[] {
  const span = b - a;
  const roots: GraphPoint[] = [];
  let px = a;
  let py = f(a);
  if (py === 0) roots.push({ x: a, y: 0 });
  for (let i = 1; i <= samples; i += 1) {
    const x = a + (span * i) / samples;
    const y = f(x);
    if (y === 0) roots.push({ x, y: 0 });
    else if (Number.isFinite(py) && Number.isFinite(y) && py !== 0 && Math.sign(py) !== Math.sign(y)) {
      const root = bisect(f, px, x);
      const at = f(root);
      const scale = Math.max(1e-9, Math.abs(py), Math.abs(y));
      if (Number.isFinite(at) && Math.abs(at) <= scale * 1e-3) roots.push({ x: root, y: 0 });
    }
    px = x;
    py = y;
  }
  return distinct(roots, span);
}

/* Where two curves y = f(x) and y = g(x) meet between a and b. */
export function findIntersections(f: (x: number) => number, g: (x: number) => number, a: number, b: number): GraphPoint[] {
  return findRoots((x) => f(x) - g(x), a, b).map((point) => ({ x: point.x, y: f(point.x) }));
}

function golden(f: (x: number) => number, a: number, b: number, kind: "max" | "min") {
  const sign = kind === "max" ? -1 : 1;
  const ratio = (Math.sqrt(5) - 1) / 2;
  let c = b - ratio * (b - a);
  let d = a + ratio * (b - a);
  for (let i = 0; i < 100 && Math.abs(b - a) > 1e-12 * Math.max(1, Math.abs(a)); i += 1) {
    if (sign * f(c) < sign * f(d)) b = d;
    else a = c;
    c = b - ratio * (b - a);
    d = a + ratio * (b - a);
  }
  return (a + b) / 2;
}

/* The local maxima and minima of y = f(x) strictly inside (a, b): each sample higher (or lower) than both neighbours, refined by golden-section search between them. */
export function findExtrema(f: (x: number) => number, a: number, b: number, samples = SAMPLES): GraphTurn[] {
  const span = b - a;
  const xs = Array.from({ length: samples + 1 }, (_, i) => a + (span * i) / samples);
  const ys = xs.map(f);
  const turns: GraphTurn[] = [];
  for (let i = 1; i < samples; i += 1) {
    const [l, m, r] = [ys[i - 1], ys[i], ys[i + 1]];
    if (![l, m, r].every(Number.isFinite)) continue;
    const kind = m > l && m >= r ? "max" : m < l && m <= r ? "min" : null;
    if (!kind) continue;
    const x = golden(f, xs[i - 1], xs[i + 1], kind);
    const y = f(x);
    if (Number.isFinite(y)) turns.push({ x, y, kind });
  }
  return distinct(turns, span);
}

/* ---------- The view ---------- */

export function zoomView(view: GraphView, factor: number, about?: GraphPoint): GraphView {
  const cx = about?.x ?? (view.xmin + view.xmax) / 2;
  const cy = about?.y ?? (view.ymin + view.ymax) / 2;
  const next = { xmin: cx - (cx - view.xmin) * factor, xmax: cx + (view.xmax - cx) * factor, ymin: cy - (cy - view.ymin) * factor, ymax: cy + (view.ymax - cy) * factor };
  /* Past these spans the samples stop meaning anything. */
  const spanX = next.xmax - next.xmin;
  if (spanX < 1e-9 || spanX > 1e9) return view;
  return next;
}

export function panView(view: GraphView, dx: number, dy: number): GraphView {
  return { xmin: view.xmin + dx, xmax: view.xmax + dx, ymin: view.ymin + dy, ymax: view.ymax + dy };
}

/* The view stretched so x and y keep the same scale in a box of this aspect (height over width), about its centre. */
export function squareView(view: GraphView, aspect: number): GraphView {
  if (!(aspect > 0)) return view;
  const cy = (view.ymin + view.ymax) / 2;
  const half = ((view.xmax - view.xmin) * aspect) / 2;
  return { ...view, ymin: cy - half, ymax: cy + half };
}

/* A number as the panel shows it: six significant figures, no trailing noise, and minus as a real minus sign. */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return value > 0 ? "∞" : value < 0 ? "−∞" : "undefined";
  const rounded = Math.abs(value) < 1e-10 ? 0 : Number(value.toPrecision(6));
  const text = Math.abs(rounded) >= 1e6 || (Math.abs(rounded) < 1e-4 && rounded !== 0) ? rounded.toExponential(4).replace(/\.?0+e/, "e") : String(rounded);
  return text.replace(/^-/, "−");
}

/* A view that shows everything a graph draws: its points, its parametric curves, and its curves over `around`'s x range, with a margin, x and y on one scale (the wider extent decides). The view given is kept when nothing can be measured. */
export function fitGraphView(items: readonly GraphItem[], around: GraphView): GraphView {
  const { lines } = readGraph(items);
  const xs: number[] = [];
  const ys: number[] = [];
  const add = (x: number, y: number) => {
    if (Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) < 1e6 && Math.abs(y) < 1e6) {
      xs.push(x);
      ys.push(y);
    }
  };
  lines.forEach((line, index) => {
    if (items[index]?.hidden) return;
    if (line.kind === "point") add(line.x, line.y);
    else if (line.kind === "parametric") for (let n = 0; n <= 200; n += 1) {
      const t = line.from + ((line.to - line.from) * n) / 200;
      add(line.fx(t), line.fy(t));
    }
    else if (line.kind === "function") for (let n = 0; n <= 200; n += 1) {
      const x = around.xmin + ((around.xmax - around.xmin) * n) / 200;
      add(x, line.f(x));
    }
  });
  if (xs.length < 2) return around;
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const half = (Math.max(x1 - x0, y1 - y0, 1e-6) / 2) * 1.2;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return { xmin: cx - half, xmax: cx + half, ymin: cy - half, ymax: cy + half };
}
