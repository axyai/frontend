"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { Hue } from "@razzui/ui/pickers/ColorSelect";
import { curvePath, parseGraphLines, tickStep, type Viewport } from "@/lib/axya/artifacts/Expression";
import { defaultGraphView, panGraphView, zoomGraphView } from "@/lib/axya/GraphPanelState";
import { cn } from "@razzui/ui/lib/utils";

/* A plotted series, which an artifact's graph draws too. */
export const artifactSeries = "[--series:var(--hue-gray)] data-[hue=red]:[--series:var(--hue-red)] data-[hue=orange]:[--series:var(--hue-orange)] data-[hue=amber]:[--series:var(--hue-amber)] data-[hue=green]:[--series:var(--hue-green)] data-[hue=teal]:[--series:var(--hue-teal)] data-[hue=blue]:[--series:var(--hue-blue)] data-[hue=indigo]:[--series:var(--hue-indigo)] data-[hue=purple]:[--series:var(--hue-purple)] data-[hue=pink]:[--series:var(--hue-pink)]";

/* The kit's one plot of Desmos-style expressions, shared by a reply's graph artifact and the chat's Graph panel: the grid, axes, and ticks, then each visible line drawn in its hue (y = f(x) as a curve, x = c as a vertical line, a point as a dot; anything else is not drawn). Drag pans; the wheel with Ctrl or Cmd, or a pinch on a trackpad, zooms about the pointer, while a plain wheel still scrolls whatever the plot sits in; with the plot focused the arrow keys pan, plus and minus zoom, and 0 returns to `home`. The view is controlled through `view` and `onViewChange`, or kept here from `defaultView` when the host passes no `view`. `children` are laid over the plot's box (collaborators' pointers, in fractions of it). Colors are the `--hue-*` tokens through `data-hue`, in app/globals.css's artifact rules. */

export type GraphPlotExpression = { id: string; latex: string; hue: Hue; hidden?: boolean };

/* The drawing's own units; the plot scales to its width at this aspect. */
const W = 600;
const H = 400;
const formatTick = (value: number) => `${Number(value.toPrecision(6))}`;

export function GraphPlot({
  expressions,
  view: controlled,
  defaultView,
  onViewChange,
  home,
  label = "Plot",
  children,
  className,
}: {
  expressions: readonly GraphPlotExpression[];
  view?: Viewport;
  defaultView?: Viewport;
  onViewChange?: (view: Viewport) => void;
  /* Where 0 returns the view to; the default view when not given. */
  home?: Viewport;
  /* The plot's name, before the keys it takes. */
  label?: string;
  children?: ReactNode;
  className?: string;
}) {
  const [own, setOwn] = useState<Viewport>(defaultView ?? home ?? defaultGraphView);
  const view = controlled ?? own;
  const resetTo = home ?? defaultView ?? defaultGraphView;
  const change = (next: Viewport) => {
    if (controlled === undefined) setOwn(next);
    onViewChange?.(next);
  };
  /* The wheel listener is native and set up once, so it reads the view and the setter as they are now. */
  const latest = useRef({ view, change });
  useLayoutEffect(() => {
    latest.current = { view, change };
  });

  const clip = useId();
  const plot = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; view: Viewport } | null>(null);
  const latexKey = expressions.map((entry) => entry.latex).join("\u0000");
  /* Parsed once per change of the text, with every line reading the constants the others define. */
  const curves = useMemo(() => parseGraphLines(latexKey.split("\u0000")), [latexKey]);
  const spanX = view.xmax - view.xmin;
  const spanY = view.ymax - view.ymin;
  const toX = (x: number) => ((x - view.xmin) / spanX) * W;
  const toY = (y: number) => H - ((y - view.ymin) / spanY) * H;
  const stepX = tickStep(spanX);
  const stepY = tickStep(spanY, 6);
  const xTicks: number[] = [];
  for (let x = Math.ceil(view.xmin / stepX) * stepX; x <= view.xmax + 1e-9; x += stepX) xTicks.push(Number(x.toFixed(10)));
  const yTicks: number[] = [];
  for (let y = Math.ceil(view.ymin / stepY) * stepY; y <= view.ymax + 1e-9; y += stepY) yTicks.push(Number(y.toFixed(10)));

  /* The plot sits in a scrolling thread or panel, so a plain wheel scrolls it; a pinch, or the wheel with Ctrl or Cmd, zooms about the pointer. The listener is native because React's wheel handler cannot prevent the page zoom. */
  useEffect(() => {
    const element = plot.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const box = element.getBoundingClientRect();
      const fx = (event.clientX - box.left) / box.width;
      const fy = (event.clientY - box.top) / box.height;
      const factor = Math.exp(Math.max(-0.25, Math.min(0.25, event.deltaY * 0.005)));
      const current = latest.current.view;
      const about = { x: current.xmin + fx * (current.xmax - current.xmin), y: current.ymax - fy * (current.ymax - current.ymin) };
      latest.current.change(zoomGraphView(current, factor, about));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  const onKey = (event: KeyboardEvent) => {
    const move = ({ ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] } as Record<string, [number, number]>)[event.key];
    if (move) {
      event.preventDefault();
      change(panGraphView(view, move[0] * spanX, move[1] * spanY));
    } else if (event.key === "+" || event.key === "=") change(zoomGraphView(view, 0.8));
    else if (event.key === "-") change(zoomGraphView(view, 1.25));
    else if (event.key === "0") change(resetTo);
  };
  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const start = drag.current;
    const box = plot.current?.getBoundingClientRect();
    if (!start || !box) return;
    const dx = ((event.clientX - start.x) / box.width) * (start.view.xmax - start.view.xmin);
    const dy = ((event.clientY - start.y) / box.height) * (start.view.ymax - start.view.ymin);
    change(panGraphView(start.view, -dx, dy));
  };

  return (
    <div className={cn("relative w-full min-w-0", className)}>
      <svg
        ref={plot}
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full bg-background cursor-grab [touch-action:none] outline-none active:cursor-grabbing"
        role="group"
        aria-label={`${label}. Drag or the arrow keys pan, plus and minus zoom, 0 resets.`}
        tabIndex={0}
        onKeyDown={onKey}
        onPointerDown={(event) => {
          /* Only the main button (or a touch or pen) pans; a right press leaves the view where it is. */
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY, view };
        }}
        onPointerMove={onMove}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <defs>
          <clipPath id={clip}>
            <rect width={W} height={H} />
          </clipPath>
        </defs>
        {xTicks.map((x) => (
          <line key={`gx${x}`} x1={toX(x)} x2={toX(x)} y1={0} y2={H} className="stroke-[color-mix(in_oklch,var(--line)_60%,transparent)] [stroke-width:1]" />
        ))}
        {yTicks.map((y) => (
          <line key={`gy${y}`} x1={0} x2={W} y1={toY(y)} y2={toY(y)} className="stroke-[color-mix(in_oklch,var(--line)_60%,transparent)] [stroke-width:1]" />
        ))}
        {view.ymin <= 0 && view.ymax >= 0 && <line x1={0} x2={W} y1={toY(0)} y2={toY(0)} className="stroke-muted-foreground [stroke-width:1.4]" />}
        {view.xmin <= 0 && view.xmax >= 0 && <line x1={toX(0)} x2={toX(0)} y1={0} y2={H} className="stroke-muted-foreground [stroke-width:1.4]" />}
        {xTicks
          .filter((x) => Math.abs(x) > 1e-9)
          .map((x) => (
            <text key={`tx${x}`} x={toX(x)} y={Math.min(H - 6, Math.max(12, toY(0) + 13))} textAnchor="middle" className="fill-muted-foreground text-[10px]">
              {formatTick(x)}
            </text>
          ))}
        {yTicks
          .filter((y) => Math.abs(y) > 1e-9)
          .map((y) => (
            <text key={`ty${y}`} x={Math.min(W - 4, Math.max(18, toX(0) - 5))} y={toY(y) + 3} textAnchor={toX(0) < 18 ? "start" : "end"} className="fill-muted-foreground text-[10px]">
              {formatTick(y)}
            </text>
          ))}
        <g clipPath={`url(#${clip})`}>
          {expressions.map((entry, index) => {
            const curve = curves[index];
            if (!curve || entry.hidden) return null;
            if (curve.kind === "curve") return <path key={entry.id} d={curvePath(curve.evaluate, view, W, H)} className={cn("fill-[none] stroke-(--series) [stroke-width:2.4] [stroke-linejoin:round]", artifactSeries)} data-hue={entry.hue} />;
            if (curve.kind === "vertical") return <line key={entry.id} x1={toX(curve.x)} x2={toX(curve.x)} y1={0} y2={H} className={cn("fill-[none] stroke-(--series) [stroke-width:2.4] [stroke-linejoin:round]", artifactSeries)} data-hue={entry.hue} />;
            if (curve.kind === "point") return <circle key={entry.id} cx={toX(curve.x)} cy={toY(curve.y)} r={4.5} className={cn("fill-(--series)", artifactSeries)} data-hue={entry.hue} />;
            return null;
          })}
        </g>
      </svg>
      {children && (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {children}
        </div>
      )}
    </div>
  );
}
