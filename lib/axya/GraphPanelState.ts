import { parseGraphLines, type GraphCurve, type Viewport } from "@/lib/axya/artifacts/Expression";

/* The Graph panel's content, as a Graph version stores it (lib/axya/PanelVersions.ts): the Desmos state the product saves, pretty-printed JSON of `{ expressions: [{ id, latex, hue?, hidden?, slider? }], viewport? }`. Reading keeps every field the panel does not use (a seed's `slider`, a viewport, anything a later version adds), and writing puts them back, so a save never drops one. Parsing an expression goes through lib/axya/artifacts/Expression.ts, the one Axya parser. Also the view arithmetic the plot and the panel share: zoom about a point, pan, and zoom to fit. */

export type GraphExpression = {
  id: string;
  latex: string;
  /* One of the ten `--hue-*` ids. */
  hue?: string;
  hidden?: boolean;
  [field: string]: unknown;
};

export type GraphState = {
  expressions: GraphExpression[];
  viewport?: Viewport;
  [field: string]: unknown;
};

export const defaultGraphView: Viewport = { xmin: -10, xmax: 10, ymin: -7.5, ymax: 7.5 };

/* The order new expressions take their color in, the chart order GraphArtifact has always used: the shared hues without gray. */
export const graphHueOrder = ["red", "orange", "amber", "green", "teal", "blue", "indigo", "purple", "pink"] as const;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const isViewport = (value: unknown): value is Viewport =>
  isRecord(value) &&
  (["xmin", "xmax", "ymin", "ymax"] as const).every((key) => typeof value[key] === "number" && Number.isFinite(value[key])) &&
  (value.xmax as number) > (value.xmin as number) &&
  (value.ymax as number) > (value.ymin as number);

/* A version's JSON as panel state. Anything unreadable is an empty graph; an expression without text or an id is skipped, and a numeric id is read as text. */
export function readGraphState(json: string): GraphState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { expressions: [] };
  }
  if (!isRecord(parsed)) return { expressions: [] };
  const list = Array.isArray(parsed.expressions) ? parsed.expressions : [];
  const expressions = list.flatMap((entry): GraphExpression[] => {
    if (!isRecord(entry) || typeof entry.latex !== "string") return [];
    const id = typeof entry.id === "string" ? entry.id : typeof entry.id === "number" ? String(entry.id) : null;
    if (id === null) return [];
    /* Versions saved before Axya named its neutral hue after the kit's "gray" say "grey". */
    return [{ ...entry, id, latex: entry.latex, ...(entry.hue === "grey" ? { hue: "gray" } : {}) }];
  });
  const { viewport, ...rest } = parsed;
  return { ...rest, expressions, ...(isViewport(viewport) ? { viewport } : {}) };
}

/* The state as a version stores it, pretty-printed as the product's PanelDiffViewer shows it. */
export function writeGraphState(state: GraphState): string {
  return JSON.stringify(state, null, 2);
}

/* Gives every expression without a color the next one in the chart order by its place, so its color stays with it when the list is reordered. */
export function withGraphHues(state: GraphState): GraphState {
  return { ...state, expressions: state.expressions.map((entry, index) => (entry.hue ? entry : { ...entry, hue: graphHueOrder[index % graphHueOrder.length] })) };
}

/* The id for a new expression: one past the highest numeric id, as Desmos numbers them. */
export function nextGraphId(expressions: readonly GraphExpression[]): string {
  const highest = expressions.reduce((most, entry) => Math.max(most, Number.parseInt(entry.id, 10) || 0), 0);
  return String(highest + 1);
}

/* The hue a new expression takes: the first in the chart order no expression has, else the next by count. */
export function nextGraphHue(expressions: readonly GraphExpression[]): string {
  const used = new Set(expressions.map((entry) => entry.hue));
  return graphHueOrder.find((hue) => !used.has(hue)) ?? graphHueOrder[expressions.length % graphHueOrder.length];
}

/* Scales the view by `factor` about a point in it (its center by default); under 1 zooms in. */
export function zoomGraphView(view: Viewport, factor: number, about?: { x: number; y: number }): Viewport {
  const x = about?.x ?? (view.xmin + view.xmax) / 2;
  const y = about?.y ?? (view.ymin + view.ymax) / 2;
  return { xmin: x - (x - view.xmin) * factor, xmax: x + (view.xmax - x) * factor, ymin: y - (y - view.ymin) * factor, ymax: y + (view.ymax - y) * factor };
}

export function panGraphView(view: Viewport, dx: number, dy: number): Viewport {
  return { xmin: view.xmin + dx, xmax: view.xmax + dx, ymin: view.ymin + dy, ymax: view.ymax + dy };
}

/* Samples a function takes over the view's width when fitting. */
const FIT_SAMPLES = 400;
/* The share of sampled heights left out at each end, so an asymptote does not flatten the rest of the curve. */
const FIT_TRIM = 0.05;

/* Zoom to fit: the points and the x = c lines, and the heights the visible functions reach over the current x range (sampled, with the top and bottom 5 percent left out), with a margin. A graph with nothing drawable keeps its view. */
export function fitGraphView(curves: readonly GraphCurve[], view: Viewport): Viewport {
  const xs: number[] = [];
  const ys: number[] = [];
  const heights: number[] = [];
  for (const curve of curves) {
    if (curve.kind === "point") {
      xs.push(curve.x);
      ys.push(curve.y);
    } else if (curve.kind === "vertical") xs.push(curve.x);
    else if (curve.kind === "curve")
      for (let n = 0; n <= FIT_SAMPLES; n += 1) {
        const y = curve.evaluate(view.xmin + ((view.xmax - view.xmin) * n) / FIT_SAMPLES);
        if (Number.isFinite(y)) heights.push(y);
      }
  }
  if (xs.length === 0 && ys.length === 0 && heights.length === 0) return view;
  heights.sort((a, b) => a - b);
  const cut = Math.floor(heights.length * FIT_TRIM);
  const kept = heights.slice(cut, heights.length - cut);
  const allY = [...ys, ...kept];
  const hasCurves = curves.some((curve) => curve.kind === "curve");
  /* Points and lines widen the x range; functions are fitted over the range as it is. */
  let xmin = Math.min(...xs, ...(hasCurves ? [view.xmin] : []));
  let xmax = Math.max(...xs, ...(hasCurves ? [view.xmax] : []));
  let ymin = allY.length ? Math.min(...allY) : view.ymin;
  let ymax = allY.length ? Math.max(...allY) : view.ymax;
  if (!Number.isFinite(xmin) || !Number.isFinite(xmax)) [xmin, xmax] = [view.xmin, view.xmax];
  /* A single value gets a unit on either side; anything else a tenth of its span. */
  const pad = (low: number, high: number): [number, number] => {
    const span = high - low;
    const margin = span > 1e-9 ? span * 0.1 : Math.max(1, Math.abs(low) * 0.1);
    return [low - margin, high + margin];
  };
  [ymin, ymax] = pad(ymin, ymax);
  if (!hasCurves) [xmin, xmax] = pad(xmin, xmax);
  return { xmin, xmax, ymin, ymax };
}

/* The visible lines' curves, each reading the constants every line defines (hidden ones included, since a hidden slider still sets its letter). */
export function visibleGraphCurves(expressions: readonly GraphExpression[]): GraphCurve[] {
  const curves = parseGraphLines(expressions.map((entry) => entry.latex));
  return curves.filter((_, index) => !expressions[index].hidden);
}
