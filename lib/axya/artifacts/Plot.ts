import type { ChartHue } from "@razzui/ui/charts/ChartFrame";
import { compileFormula, evaluateFormula, readConstants, type Scope } from "./Formula";
import { failed, finite, isRecord, readJsonObject, text, type Read } from "./Json";

/* The plot artifact's model: functions of x, parametric curves in t, and data series, on linear or logarithmic axes (either may run reversed, as a Hertzsprung-Russell diagram's temperature does), with constants given as numbers or formulas, marks at a value, a curve's own maximum found numerically, and readouts computed from the constants. Everything is evaluated here from the formulas in the block, through Formula.ts, never eval. No React. */

export type PlotScale = "linear" | "log";
export type PlotAxis = { label?: string; unit?: string; min?: number; max?: number; scale: PlotScale; reverse: boolean };
export type PlotFunction = { kind: "function"; label: string; source: string; f: (x: number) => number; hue?: ChartHue; peak: boolean; dashed: boolean; domain?: [number, number] };
export type PlotParametric = { kind: "parametric"; label: string; source: string; fx: (t: number) => number; fy: (t: number) => number; t: [number, number]; hue?: ChartHue; dashed: boolean };
export type PlotCurve = PlotFunction | PlotParametric;
export type PlotPoint = { x: number; y: number; name?: string };
export type PlotSeries = { label: string; points: PlotPoint[]; hue?: ChartHue; style: "points" | "line" };
export type PlotMark = { x?: number; y?: number; label?: string };
export type PlotReadout = { label: string; value: number; unit?: string; digits: number };
export type Plot = {
  title?: string;
  x: PlotAxis;
  y: PlotAxis;
  curves: PlotCurve[];
  series: PlotSeries[];
  marks: PlotMark[];
  readouts: PlotReadout[];
  aspect: "auto" | "equal";
  scope: Scope;
};

export const plotLimits = { curves: 8, series: 8, points: 2000, marks: 12, readouts: 8, samples: 480 };

const hues: readonly ChartHue[] = ["blue", "amber", "pink", "indigo", "orange", "teal", "purple", "green", "red", "gray"];
/* A reply may still spell the neutral hue "grey"; it is the kit's "gray". */
const hueOf = (value: unknown): ChartHue | undefined => {
  const name = value === "grey" ? "gray" : value;
  return hues.find((hue) => hue === name);
};

function readAxis(value: unknown, name: "x" | "y"): Read<PlotAxis> {
  if (value === undefined) return { ok: true, value: { scale: "linear", reverse: false } };
  if (!isRecord(value)) return failed(`"${name}" should be an object such as {"label": "Wavelength", "unit": "nm"}.`);
  const scale = value.scale === undefined || value.scale === "linear" ? "linear" : value.scale === "log" ? "log" : null;
  if (!scale) return failed(`The ${name} scale is "linear" or "log".`);
  const min = finite(value.min);
  const max = finite(value.max);
  if (min !== undefined && max !== undefined && min >= max) return failed(`The ${name} axis needs min below max.`);
  if (scale === "log" && ((min !== undefined && min <= 0) || (max !== undefined && max <= 0))) return failed(`A logarithmic ${name} axis needs positive bounds.`);
  return { ok: true, value: { label: text(value.label), unit: text(value.unit), min, max, scale, reverse: value.reverse === true } };
}

function readRange(value: unknown, scope: Scope): [number, number] | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const ends = value.map((end) => (typeof end === "number" ? end : typeof end === "string" ? evaluateFormula(end, scope) : NaN));
  return ends.every(Number.isFinite) && ends[0] < ends[1] ? [ends[0], ends[1]] : null;
}

const numberOrFormula = (value: unknown, scope: Scope): number | undefined => {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "string") {
    const result = evaluateFormula(value, scope);
    return Number.isFinite(result) ? result : undefined;
  }
  return undefined;
};

export function parsePlot(content: string): Read<Plot> {
  const body = readJsonObject(content);
  if (!body.ok) return body;
  const spec = body.value;
  const x = readAxis(spec.x, "x");
  if (!x.ok) return x;
  const y = readAxis(spec.y, "y");
  if (!y.ok) return y;
  const read = readConstants(isRecord(spec.constants) ? spec.constants : {});
  if (read.error) return failed(read.error);
  const scope = read.scope;
  const curves: PlotCurve[] = [];
  const list = (key: string) => (spec[key] === undefined ? [] : Array.isArray(spec[key]) ? (spec[key] as unknown[]) : null);
  const functions = list("curves");
  const parametric = list("parametric");
  const seriesList = list("series");
  if (!functions || !parametric || !seriesList) return failed('"curves", "parametric", and "series" are lists.');
  if (functions.length + parametric.length > plotLimits.curves) return failed(`A plot draws at most ${plotLimits.curves} curves.`);
  try {
    functions.forEach((entry, index) => {
      if (!isRecord(entry) || typeof entry.y !== "string") throw new Error(`Curve ${index + 1} needs "y", a formula in x.`);
      const f = compileFormula(entry.y, ["x"], scope);
      const domain = entry.domain === undefined ? undefined : readRange(entry.domain, scope);
      if (domain === null) throw new Error(`Curve ${index + 1} has a domain that is not [from, to].`);
      curves.push({ kind: "function", label: text(entry.label) ?? entry.y, source: entry.y, f: (v) => f(v), hue: hueOf(entry.hue), peak: entry.peak === true, dashed: entry.dashed === true, domain });
    });
    parametric.forEach((entry, index) => {
      if (!isRecord(entry) || typeof entry.x !== "string" || typeof entry.y !== "string") throw new Error(`Parametric curve ${index + 1} needs "x" and "y", formulas in t.`);
      const fx = compileFormula(entry.x, ["t"], scope);
      const fy = compileFormula(entry.y, ["t"], scope);
      const t = readRange(entry.t, scope);
      if (!t) throw new Error(`Parametric curve ${index + 1} needs "t": [from, to].`);
      curves.push({ kind: "parametric", label: text(entry.label) ?? `(${entry.x}, ${entry.y})`, source: `x = ${entry.x}, y = ${entry.y}`, fx: (v) => fx(v), fy: (v) => fy(v), t, hue: hueOf(entry.hue), dashed: entry.dashed === true });
    });
  } catch (problem) {
    return failed((problem as Error).message);
  }
  if (seriesList.length > plotLimits.series) return failed(`A plot draws at most ${plotLimits.series} data series.`);
  const series: PlotSeries[] = [];
  for (const [index, entry] of seriesList.entries()) {
    if (!isRecord(entry) || !Array.isArray(entry.points)) return failed(`Series ${index + 1} needs "points": [[x, y], ...].`);
    if (entry.points.length > plotLimits.points) return failed(`A series holds at most ${plotLimits.points} points.`);
    const points: PlotPoint[] = [];
    for (const point of entry.points) {
      if (!Array.isArray(point) || typeof point[0] !== "number" || typeof point[1] !== "number") return failed(`Series ${index + 1} has a point that is not [x, y] or [x, y, "name"].`);
      points.push({ x: point[0], y: point[1], name: typeof point[2] === "string" ? point[2] : undefined });
    }
    series.push({ label: text(entry.label) ?? `Series ${index + 1}`, points, hue: hueOf(entry.hue), style: entry.style === "line" ? "line" : "points" });
  }
  if (curves.length === 0 && series.length === 0) return failed("The plot has nothing to draw: give curves, parametric curves, or series.");
  const marks: PlotMark[] = [];
  const readouts: PlotReadout[] = [];
  try {
    for (const entry of list("marks") ?? []) {
      if (!isRecord(entry)) continue;
      marks.push({ x: numberOrFormula(entry.x, scope), y: numberOrFormula(entry.y, scope), label: text(entry.label) });
    }
    for (const entry of list("readouts") ?? []) {
      if (!isRecord(entry) || typeof entry.value !== "string" && typeof entry.value !== "number") continue;
      const value = numberOrFormula(entry.value, scope);
      if (value === undefined) throw new Error(`The readout ${text(entry.label) ?? ""} does not give a finite number.`);
      readouts.push({ label: text(entry.label) ?? String(entry.value), value, unit: text(entry.unit), digits: Math.min(10, Math.max(1, finite(entry.digits) ?? 4)) });
    }
  } catch (problem) {
    return failed((problem as Error).message);
  }
  if (marks.length > plotLimits.marks || readouts.length > plotLimits.readouts) return failed(`A plot holds at most ${plotLimits.marks} marks and ${plotLimits.readouts} readouts.`);
  return { ok: true, value: { title: text(spec.title), x: x.value, y: y.value, curves, series, marks, readouts, aspect: spec.aspect === "equal" ? "equal" : "auto", scope } };
}

/* ---------- Sampling ---------- */

/* `count + 1` values from `from` to `to`, evenly in the axis's own scale. */
export function sampleAxis(from: number, to: number, scale: PlotScale, count: number): number[] {
  if (scale === "log") {
    const a = Math.log10(from);
    const b = Math.log10(to);
    return Array.from({ length: count + 1 }, (_, n) => 10 ** (a + ((b - a) * n) / count));
  }
  return Array.from({ length: count + 1 }, (_, n) => from + ((to - from) * n) / count);
}

/* A curve's points in data space, null where it is undefined, so a path breaks there. */
export function sampleCurve(curve: PlotCurve, xDomain: [number, number], xScale: PlotScale, count = plotLimits.samples): (PlotPoint | null)[] {
  if (curve.kind === "parametric") {
    return sampleAxis(curve.t[0], curve.t[1], "linear", count).map((t) => {
      const point = { x: curve.fx(t), y: curve.fy(t) };
      return Number.isFinite(point.x) && Number.isFinite(point.y) ? point : null;
    });
  }
  const from = Math.max(xDomain[0], curve.domain?.[0] ?? -Infinity);
  const to = Math.min(xDomain[1], curve.domain?.[1] ?? Infinity);
  if (!(from < to)) return [];
  return sampleAxis(from, to, xScale, count).map((x) => {
    const y = curve.f(x);
    return Number.isFinite(y) ? { x, y } : null;
  });
}

/* The x where a function is largest on its plotted domain: the best sample, then a golden-section search between its neighbours. */
export function peakOf(curve: PlotFunction, xDomain: [number, number], xScale: PlotScale): PlotPoint | null {
  const points = sampleCurve(curve, xDomain, xScale, 2000);
  let best = -1;
  points.forEach((point, index) => {
    if (point && (best < 0 || point.y > points[best]!.y)) best = index;
  });
  if (best < 0) return null;
  let a = points[Math.max(0, best - 1)]?.x ?? points[best]!.x;
  let b = points[Math.min(points.length - 1, best + 1)]?.x ?? points[best]!.x;
  const ratio = (Math.sqrt(5) - 1) / 2;
  for (let step = 0; step < 80 && b - a > Math.abs(b) * 1e-13; step += 1) {
    const c = b - ratio * (b - a);
    const d = a + ratio * (b - a);
    if (curve.f(c) >= curve.f(d)) b = d;
    else a = c;
  }
  const x = (a + b) / 2;
  const y = curve.f(x);
  return Number.isFinite(y) && y >= points[best]!.y ? { x, y } : points[best];
}

/* ---------- Ranges and ticks ---------- */

function padRange(low: number, high: number, scale: PlotScale, startAtZero: boolean): [number, number] {
  if (scale === "log") {
    if (low === high) return [low / 10, high * 10];
    const factor = (high / low) ** 0.05;
    return [low / factor, high * factor];
  }
  if (low === high) return low === 0 ? [-1, 1] : [Math.min(0, low * 2), Math.max(0, high * 2)];
  const pad = (high - low) * 0.05;
  return [startAtZero && low >= 0 && low <= (high - low) * 0.25 ? 0 : low - pad, high + pad];
}

/* The data range each axis shows: the block's own bounds where given, otherwise what the curves and series reach, a logarithmic axis never going below a millionth of its largest value. */
export function plotRanges(plot: Plot): { x: [number, number]; y: [number, number] } {
  const xs: number[] = [];
  const ys: number[] = [];
  /* Data points count in full; curves only down to a millionth of the largest value, so a curve's vanishing tail does not stretch a logarithmic axis. */
  const curveYs: number[] = [];
  const positive = (scale: PlotScale) => (value: number) => scale === "linear" || value > 0;
  for (const series of plot.series)
    for (const point of series.points) {
      if (positive(plot.x.scale)(point.x)) xs.push(point.x);
      if (positive(plot.y.scale)(point.y)) ys.push(point.y);
    }
  for (const curve of plot.curves) {
    if (curve.kind === "parametric") {
      for (const point of sampleCurve(curve, [0, 1], "linear", 240)) {
        if (!point) continue;
        if (positive(plot.x.scale)(point.x)) xs.push(point.x);
        if (positive(plot.y.scale)(point.y)) curveYs.push(point.y);
      }
    } else if (curve.domain) xs.push(...curve.domain.filter(positive(plot.x.scale)));
  }
  let x: [number, number];
  if (plot.x.min !== undefined && plot.x.max !== undefined) x = [plot.x.min, plot.x.max];
  else {
    const auto = xs.length ? padRange(Math.min(...xs), Math.max(...xs), plot.x.scale, false) : plot.x.scale === "log" ? ([1, 10] as [number, number]) : ([-5, 5] as [number, number]);
    x = [plot.x.min ?? auto[0], plot.x.max ?? auto[1]];
  }
  for (const curve of plot.curves) {
    if (curve.kind !== "function") continue;
    for (const point of sampleCurve(curve, x, plot.x.scale, 240)) if (point && positive(plot.y.scale)(point.y)) curveYs.push(point.y);
  }
  let y: [number, number];
  if (plot.y.min !== undefined && plot.y.max !== undefined) y = [plot.y.min, plot.y.max];
  else {
    const all = [...ys, ...curveYs];
    const high = all.length ? Math.max(...all) : 1;
    const curveLow = curveYs.length ? Math.min(...curveYs) : Infinity;
    const low = Math.min(ys.length ? Math.min(...ys) : Infinity, plot.y.scale === "log" ? Math.max(curveLow, high * 1e-6) : curveLow);
    const auto = all.length ? padRange(low, high, plot.y.scale, true) : plot.y.scale === "log" ? ([1, 10] as [number, number]) : ([0, 1] as [number, number]);
    y = [plot.y.min ?? auto[0], plot.y.max ?? auto[1]];
  }
  return { x, y };
}

/* Gridline values inside [low, high]: 1, 2, or 5 times a power of ten on a linear axis; the powers of ten on a logarithmic one, with 2 and 5 between them when the range is short, and every other power when it is long. */
export function axisTicks(low: number, high: number, scale: PlotScale, count = 5): number[] {
  if (scale === "log") {
    const a = Math.floor(Math.log10(low));
    const b = Math.ceil(Math.log10(high));
    const decades = b - a;
    const stride = Math.max(1, Math.ceil(decades / 7));
    const out: number[] = [];
    for (let power = a; power <= b; power += 1) {
      const multipliers = decades <= 2 ? [1, 2, 5] : [1];
      if ((power - a) % stride !== 0 && multipliers.length === 1) continue;
      for (const m of multipliers) {
        const value = Number((m * 10 ** power).toPrecision(12));
        if (value >= low * (1 - 1e-9) && value <= high * (1 + 1e-9)) out.push(value);
      }
    }
    return out;
  }
  const raw = (high - low) / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(raw || 1));
  const unit = raw / power;
  const step = (unit < 1.5 ? 1 : unit < 3.5 ? 2 : unit < 7.5 ? 5 : 10) * power;
  const out: number[] = [];
  for (let value = Math.ceil(low / step - 1e-9) * step; value <= high + step * 1e-9; value += step) out.push(Number(value.toPrecision(12)));
  return out;
}

const superscript: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
const grouped = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 6 });

/* A number as a scientist writes it on an axis or in a readout: grouped digits in an ordinary range (5,772 or 0.0155), and a power of ten outside it (2.6×10¹³, 10⁻⁴). */
export function formatQuantity(value: number, digits = 4): string {
  if (value === 0) return "0";
  if (!Number.isFinite(value)) return String(value);
  const magnitude = Math.abs(value);
  if (magnitude >= 1e-3 && magnitude < 1e6) return grouped.format(Number(value.toPrecision(digits)));
  const exponent = Math.floor(Math.log10(magnitude));
  const mantissa = Number((value / 10 ** exponent).toPrecision(digits));
  const power = `10${String(exponent).replace(/./g, (c) => superscript[c] ?? c)}`;
  if (Math.abs(mantissa) === 1) return mantissa < 0 ? `−${power}` : power;
  if (Math.abs(mantissa) >= 10) return formatQuantity(value, digits - 1);
  return `${String(mantissa).replace("-", "−")}×${power}`;
}

/* An axis's title with its unit, "Wavelength (nm)". */
export const axisTitle = (axis: PlotAxis, fallback: string) => (axis.label ? (axis.unit ? `${axis.label} (${axis.unit})` : axis.label) : axis.unit ? `${fallback} (${axis.unit})` : fallback);
