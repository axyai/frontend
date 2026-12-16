"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Eye, EyeOff, House, Plus, Sigma, X, ZoomIn, ZoomOut } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { ColorDot, ColorSelect, hues } from "@razzui/ui/pickers/ColorSelect";
import { Menu } from "@razzui/ui/overlays/Menu";
import { Math as Tex } from "@razzui/ui/content/Math";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Slider } from "@razzui/ui/inputs/Slider";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { artifactSeries } from "@/components/products/axya/GraphPlot";
import { PanelFoot, PanelSave, SaveNotices, ToolGap, ToolRow, ViewOnlyRow } from "@/components/products/axya/panels/PanelParts";
import { setPanelSelection } from "@/components/products/axya/panels/PanelSelection";
import { tickStep } from "@/lib/axya/artifacts/Expression";
import { findExtrema, findIntersections, findRoots, formatNumber, graphLineTex, panView, readGraph, squareView, zoomView, type GraphLine, type GraphPoint } from "@/lib/axya/panels/Graph";
import { DEFAULT_GRAPH_VIEW, type GraphContent, type GraphItem, type GraphView } from "@/lib/axya/panels/PanelContent";
import { editPanel, type PanelDocument } from "@/lib/axya/panels/PanelStore";
import { cn } from "@razzui/ui/lib/utils";

/* A graph on the desk, Axya's own plotter: the expressions in a list (beside the plot from 560px of the pane, above it below that), each a line typed the way it is written ("y = sin(a x)", "(cos(t), sin(t))", "(1, 2)", "a = 2") and read by lib/axya/panels/Graph.ts on the answers' own safe evaluator, never eval. A constant gets a slider; a parametric curve its range of t; a line that cannot be drawn says why under it. The plot pans by dragging, zooms with the wheel (or a pinch) about the pointer, and with the keyboard (arrows, plus, minus, 0 for home); pointing near a curve traces it with its coordinates. Roots, extrema, and intersections are found numerically when asked for (Find), drawn as rings that name their point. x and y keep one scale. The expressions and the view are the panel's content, saved as they change. */

const hueOrder = ["blue", "red", "green", "purple", "orange", "teal", "pink", "indigo", "amber"] as const;
const lineClass = cn("fill-[none] stroke-(--series) [stroke-width:2.25] [stroke-linejoin:round] [stroke-linecap:round]", artifactSeries);

let made = 0;
const newId = () => `g${Date.now().toString(36)}${(made++).toString(36)}`;

type Analysis = { roots: boolean; extrema: boolean; meets: boolean };
type Marked = GraphPoint & { label: string; hue: string };

/* Samples y = f(x) across the box into path data, broken where f is undefined or leaps across the view. */
function functionPath(f: (x: number) => number, view: GraphView, width: number, height: number, from = -Infinity, to = Infinity) {
  const samples = Math.min(1600, Math.max(200, Math.round(width * 1.5)));
  const spanX = view.xmax - view.xmin;
  const spanY = view.ymax - view.ymin;
  let d = "";
  let last: number | null = null;
  for (let n = 0; n <= samples; n += 1) {
    const x = view.xmin + (spanX * n) / samples;
    if (x < from || x > to) {
      last = null;
      continue;
    }
    const y = f(x);
    if (!Number.isFinite(y) || Math.abs(y - (view.ymin + view.ymax) / 2) > spanY * 50) {
      last = null;
      continue;
    }
    const px = ((x - view.xmin) / spanX) * width;
    const py = height - ((y - view.ymin) / spanY) * height;
    d += `${last === null || Math.abs(y - last) > spanY * 1.5 ? "M" : "L"}${px.toFixed(1)} ${py.toFixed(1)}`;
    last = y;
  }
  return d;
}

/* A curve given by two functions of a parameter, sampled evenly in it. */
function parametricPath(fx: (t: number) => number, fy: (t: number) => number, from: number, to: number, view: GraphView, width: number, height: number) {
  const spanX = view.xmax - view.xmin;
  const spanY = view.ymax - view.ymin;
  let d = "";
  let pen = false;
  for (let n = 0; n <= 800; n += 1) {
    const t = from + ((to - from) * n) / 800;
    const x = fx(t);
    const y = fy(t);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${(((x - view.xmin) / spanX) * width).toFixed(1)} ${(height - ((y - view.ymin) / spanY) * height).toFixed(1)}`;
    pen = true;
  }
  return d;
}

function ticks(min: number, max: number, count: number) {
  const step = tickStep(max - min, count);
  const list: number[] = [];
  for (let value = Math.ceil(min / step) * step; value <= max + step * 1e-9; value += step) list.push(Number(value.toFixed(12)));
  return list;
}

function GraphPlotArea({ content, lines, editable, analysis, onView }: { content: GraphContent; lines: GraphLine[]; editable: boolean; analysis: Analysis; onView: (view: GraphView) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const clip = useId();
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: Math.floor(entry.contentRect.width),
        height: Math.floor(entry.contentRect.height),
      }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const { width, height } = size;
  /* One scale for x and y: the stored x range holds, and y follows the box's shape about the stored centre. */
  const view = useMemo(() => (width > 0 && height > 0 ? squareView(content.view, height / width) : content.view), [content.view, width, height]);
  const toX = (x: number) => ((x - view.xmin) / (view.xmax - view.xmin)) * width;
  const toY = (y: number) => height - ((y - view.ymin) / (view.ymax - view.ymin)) * height;
  const fromX = (px: number) => view.xmin + (px / width) * (view.xmax - view.xmin);
  const fromY = (py: number) => view.ymax - (py / height) * (view.ymax - view.ymin);

  const latest = useRef({ view, onView });
  useLayoutEffect(() => {
    latest.current = { view, onView };
  });
  /* The wheel zooms about the pointer; the listener is native so it can keep the page from scrolling. */
  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const { view: current, onView: change } = latest.current;
      const at = {
        x: current.xmin + ((event.clientX - rect.left) / rect.width) * (current.xmax - current.xmin),
        y: current.ymax - ((event.clientY - rect.top) / rect.height) * (current.ymax - current.ymin),
      };
      change(zoomView(current, Math.exp(Math.max(-0.5, Math.min(0.5, event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)))), at));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  const drag = useRef<{ x: number; y: number; view: GraphView } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pointer, setPointer] = useState<{ px: number; py: number } | null>(null);

  const visible = content.items.map((item, index) => ({ item, line: lines[index] })).filter(({ item, line }) => !item.hidden && line && line.kind !== "empty" && line.kind !== "error");
  const functions = visible.filter(
    (
      entry,
    ): entry is {
      item: GraphItem;
      line: Extract<GraphLine, { kind: "function" }>;
    } => entry.line.kind === "function",
  );

  /* Points of interest across the view, found again when the view or the lines change. */
  const marked = useMemo(() => {
    const found: Marked[] = [];
    const hueOf = (item: GraphItem) => item.hue ?? "gray";
    const from = view.xmin;
    const to = view.xmax;
    if (analysis.roots)
      for (const { item, line } of functions)
        for (const point of findRoots(line.f, from, to))
          found.push({
            ...point,
            label: `Root of ${item.text.trim()}`,
            hue: hueOf(item),
          });
    if (analysis.extrema)
      for (const { item, line } of functions)
        for (const turn of findExtrema(line.f, from, to))
          found.push({
            ...turn,
            label: `${turn.kind === "max" ? "Maximum" : "Minimum"} of ${item.text.trim()}`,
            hue: hueOf(item),
          });
    if (analysis.meets)
      for (let i = 0; i < Math.min(functions.length, 6); i += 1)
        for (let j = i + 1; j < Math.min(functions.length, 6); j += 1)
          for (const point of findIntersections(functions[i].line.f, functions[j].line.f, from, to))
            found.push({
              ...point,
              label: `Where ${functions[i].item.text.trim()} meets ${functions[j].item.text.trim()}`,
              hue: "gray",
            });
    return found.filter((point) => point.y >= view.ymin && point.y <= view.ymax).slice(0, 200);
    // Recomputed per view and per change of the lines, which `content.items` carries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, content.items, analysis.roots, analysis.extrema, analysis.meets]);

  /* The trace: the function curve nearest the pointer, within 28px, and its point at the pointer's x. */
  const trace = useMemo(() => {
    if (!pointer || dragging) return null;
    const x = fromX(pointer.px);
    let best: {
      point: GraphPoint;
      hue: string;
      label: string;
      distance: number;
    } | null = null;
    for (const point of marked) {
      const distance = Math.hypot(toX(point.x) - pointer.px, toY(point.y) - pointer.py);
      if (distance < 10 && (!best || distance < best.distance)) best = { point, hue: point.hue, label: point.label, distance };
    }
    if (best) return best;
    for (const { item, line } of functions) {
      const y = line.f(x);
      if (!Number.isFinite(y)) continue;
      const distance = Math.abs(toY(y) - pointer.py);
      if (distance < 28 && (!best || distance < best.distance))
        best = {
          point: { x, y },
          hue: item.hue ?? "gray",
          label: item.text.trim(),
          distance,
        };
    }
    return best;
    // The pointer and what is drawn decide it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointer, dragging, marked, functions.length, view, content.items]);

  /* Labels too near an edge to be read whole are left out; their grid lines stay. */
  const xTicks = width > 0 ? ticks(view.xmin, view.xmax, Math.max(4, Math.round(width / 90))) : [];
  const yTicks = height > 0 ? ticks(view.ymin, view.ymax, Math.max(3, Math.round(height / 70))) : [];
  const xLabels = xTicks.filter((x) => Math.abs(x) > 1e-12 && toX(x) > 16 && toX(x) < width - 16);
  const yLabels = yTicks.filter((y) => Math.abs(y) > 1e-12 && toY(y) > 10 && toY(y) < height - 10);
  const axisY = Math.min(height - 6, Math.max(14, toY(0) + 14));
  const axisX = toX(0);
  const step = (dx: number, dy: number) => onView(panView(content.view, (content.view.xmax - content.view.xmin) * dx, (view.ymax - view.ymin) * dy));

  return (
    <div ref={box} className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-background">
      <svg
        ref={svg}
        width={width}
        height={height}
        className="absolute inset-0 block touch-none cursor-grab select-none outline-none active:cursor-grabbing"
        role="img"
        aria-label={`Plot of ${visible.length} ${visible.length === 1 ? "expression" : "expressions"}, x from ${formatNumber(view.xmin)} to ${formatNumber(view.xmax)}. Drag or use the arrow keys to move, the wheel or plus and minus to zoom, 0 to go home.`}
        tabIndex={0}
        onKeyDown={(event: KeyboardEvent<SVGSVGElement>) => {
          const keys: Record<string, () => void> = {
            ArrowLeft: () => step(-0.1, 0),
            ArrowRight: () => step(0.1, 0),
            ArrowUp: () => step(0, 0.1),
            ArrowDown: () => step(0, -0.1),
            "+": () => onView(zoomView(content.view, 0.8)),
            "=": () => onView(zoomView(content.view, 0.8)),
            "-": () => onView(zoomView(content.view, 1.25)),
            "0": () => onView({ ...DEFAULT_GRAPH_VIEW }),
          };
          const run = keys[event.key];
          if (!run) return;
          event.preventDefault();
          run();
        }}
        onPointerDown={(event: PointerEvent<SVGSVGElement>) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY, view };
          setDragging(true);
        }}
        onPointerMove={(event: PointerEvent<SVGSVGElement>) => {
          const rect = event.currentTarget.getBoundingClientRect();
          setPointer({
            px: event.clientX - rect.left,
            py: event.clientY - rect.top,
          });
          const start = drag.current;
          if (!start || width <= 0) return;
          const dx = ((event.clientX - start.x) / width) * (start.view.xmax - start.view.xmin);
          const dy = ((event.clientY - start.y) / height) * (start.view.ymax - start.view.ymin);
          onView(panView(start.view, -dx, dy));
        }}
        onPointerUp={() => {
          drag.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(false);
        }}
        onPointerLeave={() => setPointer(null)}
      >
        <defs>
          <clipPath id={clip}>
            <rect width={width} height={height} />
          </clipPath>
        </defs>
        {xTicks.map((x) => (
          <line key={`gx${x}`} x1={toX(x)} x2={toX(x)} y1={0} y2={height} className="stroke-[color-mix(in_oklch,var(--line)_55%,transparent)] [stroke-width:1]" />
        ))}
        {yTicks.map((y) => (
          <line key={`gy${y}`} x1={0} x2={width} y1={toY(y)} y2={toY(y)} className="stroke-[color-mix(in_oklch,var(--line)_55%,transparent)] [stroke-width:1]" />
        ))}
        {view.ymin <= 0 && view.ymax >= 0 && <line x1={0} x2={width} y1={toY(0)} y2={toY(0)} className="stroke-[color-mix(in_oklch,var(--muted-foreground)_70%,transparent)] [stroke-width:1.25]" />}
        {view.xmin <= 0 && view.xmax >= 0 && <line x1={axisX} x2={axisX} y1={0} y2={height} className="stroke-[color-mix(in_oklch,var(--muted-foreground)_70%,transparent)] [stroke-width:1.25]" />}
        {xLabels.map((x) => (
          <text key={`tx${x}`} x={toX(x)} y={axisY} textAnchor="middle" className="fill-muted-foreground text-[10.5px] tabular-nums">
            {formatNumber(x)}
          </text>
        ))}
        {yLabels.map((y) => (
          <text key={`ty${y}`} x={Math.min(width - 4, Math.max(4, axisX - 6))} y={toY(y) + 3.5} textAnchor={axisX - 6 < 24 ? "start" : "end"} className="fill-muted-foreground text-[10.5px] tabular-nums">
            {formatNumber(y)}
          </text>
        ))}
        <g clipPath={`url(#${clip})`}>
          {width > 0 &&
            visible.map(({ item, line }) => {
              const hue = item.hue ?? "gray";
              if (line.kind === "function") return <path key={item.id} d={functionPath(line.f, view, width, height, line.from, line.to)} className={lineClass} data-hue={hue} />;
              if (line.kind === "sideways") {
                const swapped = {
                  xmin: view.ymin,
                  xmax: view.ymax,
                  ymin: view.xmin,
                  ymax: view.xmax,
                };
                return <path key={item.id} d={parametricPath(line.g, (y) => y, swapped.xmin, swapped.xmax, view, width, height)} className={lineClass} data-hue={hue} />;
              }
              if (line.kind === "parametric") return <path key={item.id} d={parametricPath(line.fx, line.fy, line.from, line.to, view, width, height)} className={lineClass} data-hue={hue} />;
              if (line.kind === "vertical") return <line key={item.id} x1={toX(line.x)} x2={toX(line.x)} y1={0} y2={height} className={lineClass} data-hue={hue} />;
              if (line.kind === "point") return <circle key={item.id} cx={toX(line.x)} cy={toY(line.y)} r={4.5} className={cn("fill-(--series)", artifactSeries)} data-hue={hue} />;
              return null;
            })}
          {marked.map((point, index) => (
            <circle key={`m${index}`} cx={toX(point.x)} cy={toY(point.y)} r={4} className={cn("fill-background stroke-(--series) [stroke-width:2]", artifactSeries)} data-hue={point.hue} />
          ))}
          {trace && <circle cx={toX(trace.point.x)} cy={toY(trace.point.y)} r={5} className={cn("fill-(--series) stroke-background [stroke-width:2]", artifactSeries)} data-hue={trace.hue} />}
        </g>
      </svg>
      {trace && (
        <div
          className="pointer-events-none absolute z-10 left-(--x) top-(--y) flex max-w-56 -translate-x-1/2 -translate-y-[calc(100%+10px)] flex-col gap-0.5 rounded-(--radius-item) border border-line bg-(--popover) px-2 py-1 shadow-(--popover-shadow) glass"
          style={
            {
              "--x": `${Math.min(width - 60, Math.max(60, toX(trace.point.x)))}px`,
              "--y": `${Math.max(48, toY(trace.point.y))}px`,
            } as React.CSSProperties
          }
        >
          <span className="truncate type-micro text-muted-foreground">{trace.label}</span>
          <span className="type-tiny font-medium tabular-nums [font-family:ui-monospace,monospace]">
            ({formatNumber(trace.point.x)}, {formatNumber(trace.point.y)})
          </span>
        </div>
      )}
    </div>
  );
}

/* One expression: its color, the line itself, show or hide, remove; then what the line needs under it (a slider, a range of t, its value, or why it is not drawn). */
function ExpressionRow({ item, line, index, editable, onChange, onRemove, onEnter, onBackspaceEmpty, onMove, register }: { item: GraphItem; line: GraphLine | undefined; index: number; editable: boolean; onChange: (item: GraphItem) => void; onRemove: () => void; onEnter: () => void; onBackspaceEmpty: () => void; onMove: (by: -1 | 1) => void; register: (node: HTMLInputElement | null) => void }) {
  const hue = item.hue ?? "gray";
  const constant = line?.kind === "constant" ? line : null;
  const min = item.min ?? (constant ? Math.min(-10, Math.floor(constant.value) - 5) : -10);
  const max = item.max ?? (constant ? Math.max(10, Math.ceil(constant.value) + 5) : 10);
  const literal = constant ? /^\s*[A-Za-z_][A-Za-z0-9_]*\s*=\s*-?\d*\.?\d+(e[+-]?\d+)?\s*$/i.test(item.text) : false;
  const name = constant?.name;
  /* The line is typeset while it is not being typed in; the field stays over it, so a press or a Tab still lands in it. */
  const [focused, setFocused] = useState(false);
  const typeset = !focused && line?.kind !== "error" ? graphLineTex(item.text) : null;
  return (
    <li className="group/row flex flex-col gap-1.5 border-b border-b-[color-mix(in_oklch,var(--line)_70%,transparent)] py-2 ps-2 pe-1.5 focus-within:bg-[color-mix(in_oklch,var(--accent)_4%,transparent)]" data-graph-row={item.id}>
      <div className="flex min-w-0 items-center gap-1.5">
        {editable ? (
          <ColorSelect
            label={`Color of line ${index + 1}`}
            value={hue}
            onChange={(next) => onChange({ ...item, hue: next })}
            colors={hues}
            trigger={
              <Button icon variant="quiet" className="size-7 min-h-7 shrink-0">
                <ColorDot color={hue} className="size-3.5" />
              </Button>
            }
          />
        ) : (
          <span className="inline-flex size-7 shrink-0 items-center justify-center">
            <ColorDot color={hue} className="size-3.5" />
          </span>
        )}
        <div className="relative flex min-w-0 flex-1">
          {typeset && (
            <span className={cn("pointer-events-none flex min-h-7 min-w-0 flex-1 items-center overflow-hidden px-1.5 py-1 text-[15px] text-foreground", item.hidden && "text-muted-foreground")} aria-hidden="true">
              <Tex tex={typeset} />
            </span>
          )}
          <input
            ref={register}
            value={item.text}
            readOnly={!editable}
            aria-label={`Line ${index + 1}`}
            spellCheck={false}
            autoComplete="off"
            placeholder={index === 0 ? "y = sin(x)" : "Type an expression"}
            className={cn("min-w-0 flex-1 rounded-(--radius-inset) border-0 bg-transparent px-1.5 py-1 text-[13.5px] text-foreground outline-none [font-family:ui-monospace,monospace] placeholder:text-muted-foreground focus-visible:bg-surface data-hidden:text-muted-foreground", typeset && "absolute inset-0 opacity-0")}
            data-hidden={item.hidden || undefined}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(event) => onChange({ ...item, text: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onEnter();
              } else if (event.key === "Backspace" && !item.text) {
                event.preventDefault();
                onBackspaceEmpty();
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                onMove(-1);
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                onMove(1);
              }
            }}
          />
        </div>
        {editable && (
          <>
            <Tooltip content={item.hidden ? "Show" : "Hide"} labels>
              <Button icon variant="quiet" className="size-7 min-h-7 shrink-0 text-muted-foreground" aria-pressed={!item.hidden} onClick={() => onChange({ ...item, hidden: !item.hidden })}>
                {item.hidden ? <EyeOff /> : <Eye />}
              </Button>
            </Tooltip>
            <Tooltip content="Remove" labels>
              <Button icon variant="quiet" className="size-7 min-h-7 shrink-0 text-muted-foreground opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 [@media(hover:none)]:opacity-100" onClick={onRemove}>
                <X />
              </Button>
            </Tooltip>
          </>
        )}
      </div>
      {line?.kind === "error" && (
        <p className="m-0 ps-9 pe-2 type-tiny text-(--failure)" role="status">
          {line.message}
        </p>
      )}
      {line?.kind === "value" && <p className="m-0 ps-9 type-tiny tabular-nums text-muted-foreground [font-family:ui-monospace,monospace]">= {formatNumber(line.value)}</p>}
      {constant && literal && name && (
        <div className="flex items-center gap-2 ps-9 pe-2">
          <span className="w-10 shrink-0 align-end type-micro tabular-nums text-muted-foreground">{formatNumber(min)}</span>
          <Slider
            aria-label={`${name}, from ${min} to ${max}`}
            value={Math.min(max, Math.max(min, constant.value))}
            min={min}
            max={max}
            step={item.step ?? Number(tickStep(max - min, 100).toPrecision(2))}
            hideReadout
            disabled={!editable}
            onChange={(value: number) =>
              onChange({
                ...item,
                text: `${name} = ${Number(value.toPrecision(6))}`,
                min,
                max,
              })
            }
            className="min-w-0 flex-1"
          />
          <span className="w-10 shrink-0 type-micro tabular-nums text-muted-foreground">{formatNumber(max)}</span>
        </div>
      )}
      {constant && !literal && <p className="m-0 ps-9 type-tiny tabular-nums text-muted-foreground [font-family:ui-monospace,monospace]">= {formatNumber(constant.value)}</p>}
      {line?.kind === "parametric" && (
        <div className="flex items-center gap-1.5 ps-9 type-tiny text-muted-foreground">
          <span>t from</span>
          <RangeInput label="t from" value={line.from} disabled={!editable} onChange={(value) => onChange({ ...item, from: value })} />
          <span>to</span>
          <RangeInput label="t to" value={line.to} disabled={!editable} onChange={(value) => onChange({ ...item, to: value })} />
        </div>
      )}
    </li>
  );
}

/* A small number field that commits on Enter or on leaving it. */
function RangeInput({ value, onChange, label, disabled }: { value: number; onChange: (value: number) => void; label: string; disabled: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const next = Number(draft);
    if (Number.isFinite(next)) onChange(next);
    setDraft(null);
  };
  return <input aria-label={label} inputMode="decimal" disabled={disabled} value={draft ?? formatNumber(value).replace("−", "-")} onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event) => event.key === "Enter" && commit()} className="w-16 rounded-(--radius-inset) border border-line bg-transparent px-1.5 py-0.5 text-[12px] tabular-nums text-foreground outline-none [font-family:ui-monospace,monospace] focus-visible:border-focus" />;
}

export function GraphDesk({ id, doc, editable }: { id: string; doc: PanelDocument; editable: boolean }) {
  const content = doc.content as GraphContent | null;
  const [analysis, setAnalysis] = useState<Analysis>({
    roots: false,
    extrema: false,
    meets: false,
  });
  /* A reader moves the view for themselves; only an editor's view is saved with the graph. */
  const [ownView, setOwnView] = useState<GraphView | null>(null);
  const [readyId] = useState(newId);
  const inputs = useRef(new Map<string, HTMLInputElement>());
  /* The row to focus once it is on the page (a row just added, or the one above a row just removed). */
  const focusNext = useRef<string | null>(null);
  const setFocusId = (rowId: string) => {
    focusNext.current = rowId;
  };
  const items = useMemo(() => content?.items ?? [], [content]);
  const { lines } = useMemo(() => readGraph(items), [items]);
  useEffect(() => {
    if (!focusNext.current) return;
    const field = inputs.current.get(focusNext.current);
    if (!field) return;
    field.focus();
    focusNext.current = null;
  });
  useEffect(
    () =>
      setPanelSelection(id, () => {
        const active = document.activeElement;
        const row = active instanceof HTMLInputElement ? items.find((item) => inputs.current.get(item.id) === active) : undefined;
        return row ? row.text : "";
      }),
    [id, items],
  );
  if (!content) return null;
  const save = (next: Partial<GraphContent>) => editPanel(id, { ...content, ...next });
  const setItems = (next: GraphItem[]) => save({ items: next });
  /* Each new line takes the next hue in order, so neighbours never share a color. */
  const nextHue = () => hueOrder[items.length % hueOrder.length];
  const add = (at = items.length, text = "") => {
    const item: GraphItem = { id: newId(), text, hue: nextHue() };
    setItems([...items.slice(0, at), item, ...items.slice(at)]);
    setFocusId(item.id);
  };
  /* An empty graph offers one ready row; typing in it makes it the first expression, under the same id, so the field keeps the focus. */
  const shown = editable && items.length === 0 ? [{ id: readyId, text: "", hue: hueOrder[0] } as GraphItem] : items;
  const update = (item: GraphItem) => (items.some((entry) => entry.id === item.id) ? setItems(items.map((entry) => (entry.id === item.id ? item : entry))) : setItems([...items, item]));
  const remove = (index: number) => {
    const next = items.filter((_, at) => at !== index);
    setItems(next);
    const neighbour = next[Math.max(0, index - 1)];
    if (neighbour) setFocusId(neighbour.id);
  };
  const toggle = (key: keyof Analysis) => setAnalysis((current) => ({ ...current, [key]: !current[key] }));
  const finding = analysis.roots || analysis.extrema || analysis.meets;

  return (
    <>
      {editable ? (
        <ToolRow label="Graph tools" end={<PanelSave id={id} doc={doc} />}>
          <TooltipGroup>
            <Button variant="quiet" className="h-8 min-h-8 shrink-0 gap-1.5 px-2 [&>svg]:size-3.5" onClick={() => add()}>
              <Plus />
              Expression
            </Button>
            <ToolGap />
            <Tooltip content="Zoom in" shortcut="+" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => save({ view: zoomView(content.view, 0.8) })}>
                <ZoomIn />
              </Button>
            </Tooltip>
            <Tooltip content="Zoom out" shortcut="-" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => save({ view: zoomView(content.view, 1.25) })}>
                <ZoomOut />
              </Button>
            </Tooltip>
            <Tooltip content="Home view" shortcut="0" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => save({ view: { ...DEFAULT_GRAPH_VIEW } })}>
                <House />
              </Button>
            </Tooltip>
            <ToolGap />
            <Menu
              label="Find points"
              align="start"
              sections={[
                {
                  id: "find",
                  label: "Mark on the curves",
                  items: [
                    {
                      id: "roots",
                      label: "Roots",
                      description: "Where a curve crosses y = 0",
                      checked: analysis.roots,
                      keepOpen: true,
                      onSelect: () => toggle("roots"),
                    },
                    {
                      id: "extrema",
                      label: "Maxima and minima",
                      description: "Where a curve turns",
                      checked: analysis.extrema,
                      keepOpen: true,
                      onSelect: () => toggle("extrema"),
                    },
                    {
                      id: "meets",
                      label: "Intersections",
                      description: "Where two curves meet",
                      checked: analysis.meets,
                      keepOpen: true,
                      onSelect: () => toggle("meets"),
                    },
                  ],
                },
              ]}
              trigger={
                <Button variant="quiet" className="h-8 min-h-8 shrink-0 gap-1.5 px-2 [&>svg]:size-3.5" aria-pressed={finding}>
                  <Sigma />
                  Find
                </Button>
              }
            />
          </TooltipGroup>
        </ToolRow>
      ) : (
        <ViewOnlyRow />
      )}
      <SaveNotices id={id} doc={doc} />
      <div className="flex min-h-0 flex-1 flex-col @min-[720px]/desk:flex-row">
        <ScrollFade fade="none" className="order-2 max-h-[42%] shrink-0 border-t border-t-line @min-[720px]/desk:order-none @min-[720px]/desk:border-t-0 @min-[720px]/desk:max-h-none @min-[720px]/desk:w-64 @min-[720px]/desk:border-b-0 @min-[720px]/desk:border-e @min-[720px]/desk:border-e-line" surface="panel" role="region" aria-label="Expressions">
          <ol className="m-0 flex list-none flex-col p-0">
            {shown.map((item, index) => (
              <ExpressionRow
                key={item.id}
                item={item}
                line={lines[index]}
                index={index}
                editable={editable}
                register={(node) => {
                  if (node) inputs.current.set(item.id, node);
                  else inputs.current.delete(item.id);
                }}
                onChange={update}
                onRemove={() => remove(index)}
                onEnter={() => add(index + 1)}
                onBackspaceEmpty={() => items.length > 1 && remove(index)}
                onMove={(by) => {
                  const target = shown[index + by];
                  if (target) inputs.current.get(target.id)?.focus();
                }}
              />
            ))}
          </ol>
          {items.length === 0 && !editable && <p className="m-0 p-3 type-small text-muted-foreground">This graph has no expressions yet.</p>}
        </ScrollFade>
        {/* Narrow, the plot comes first, so a phone's half-open sheet shows the graph and the list follows it. */}
        <GraphPlotArea content={editable || !ownView ? content : { ...content, view: ownView }} lines={lines} editable={editable} analysis={analysis} onView={(view) => (editable ? save({ view }) : setOwnView(view))} />
      </div>
      <PanelFoot>
        {editable ? (
          <>
            Write <code className="[font-family:ui-monospace,monospace]">y = x^2</code>, <code className="[font-family:ui-monospace,monospace]">(cos(t), sin(t))</code>, <code className="[font-family:ui-monospace,monospace]">(1, 2)</code>, or <code className="[font-family:ui-monospace,monospace]">a = 2</code> for a slider.
          </>
        ) : (
          "Drag the plot to move it, and scroll to zoom."
        )}
      </PanelFoot>
    </>
  );
}
