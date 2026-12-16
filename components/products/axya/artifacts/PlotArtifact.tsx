"use client";

import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ChartFrame, ChartTooltip, chartAxisTitle, chartBaseline, chartDot, chartGridline, chartLine, chartTick, hueOf, useHiddenSeries, type ChartHue, type ChartTableData, type LegendEntry, type TooltipRow } from "@razzui/ui/charts/ChartFrame";
import { labelWidth, linePath } from "@razzui/ui/charts/ChartScale";
import { ArtifactFailure, ArtifactFrame, Provenance } from "@/components/products/axya/artifacts/Frame";
import { axisTicks, axisTitle, formatQuantity, parsePlot, peakOf, plotRanges, sampleAxis, sampleCurve, type Plot, type PlotAxis, type PlotFunction, type PlotPoint } from "@/lib/axya/artifacts/Plot";

/* A plot computed from its formulas and data on the kit's chart frame: functions of x, parametric curves, and data series on linear or logarithmic axes (either may be reversed), with units in the axis titles, a legend in each curve's own hue that hides and shows it, the maximum of a curve found and labelled when asked, marks at given values, readouts computed from the constants, and the table behind it. Pointing at the plot, or moving along it with the arrow keys once it has focus, reads every curve at that x exactly, and the nearest data point by name. */

const MARGIN = { top: 26, right: 16, bottom: 42 };

type Item = { key: string; label: string; hue: ChartHue; kind: "curve" | "parametric" | "series" };

function scaleFor(axis: PlotAxis, [low, high]: [number, number], from: number, to: number) {
  const log = axis.scale === "log";
  const a = log ? Math.log10(low) : low;
  const b = log ? Math.log10(high) : high;
  const forward = (value: number) => {
    const t = ((log ? Math.log10(value) : value) - a) / (b - a);
    return from + (axis.reverse ? 1 - t : t) * (to - from);
  };
  const inverse = (pixel: number) => {
    const raw = (pixel - from) / (to - from);
    const t = axis.reverse ? 1 - raw : raw;
    const value = a + t * (b - a);
    return log ? 10 ** value : value;
  };
  return { forward, inverse };
}

function PlotCanvas({ plot, items, hidden, width, ranges }: { plot: Plot; items: Item[]; hidden: ReadonlySet<string>; width: number; ranges: { x: [number, number]; y: [number, number] } }) {
  const clip = useId();
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const yTicksRaw = axisTicks(ranges.y[0], ranges.y[1], plot.y.scale, 5);
  const left = Math.max(36, ...yTicksRaw.map((tick) => labelWidth(formatQuantity(tick, 3)) + 12));
  const inner = Math.max(80, width - left - MARGIN.right);
  let { x: xRange, y: yRange } = ranges;
  let innerHeight = Math.min(340, Math.max(200, inner * 0.6));
  if (plot.aspect === "equal" && plot.x.scale === "linear" && plot.y.scale === "linear") {
    const desired = (inner * (yRange[1] - yRange[0])) / (xRange[1] - xRange[0]);
    innerHeight = Math.min(480, Math.max(200, desired));
    const unit = Math.max((xRange[1] - xRange[0]) / inner, (yRange[1] - yRange[0]) / innerHeight);
    const cx = (xRange[0] + xRange[1]) / 2;
    const cy = (yRange[0] + yRange[1]) / 2;
    xRange = [cx - (unit * inner) / 2, cx + (unit * inner) / 2];
    yRange = [cy - (unit * innerHeight) / 2, cy + (unit * innerHeight) / 2];
  }
  const height = MARGIN.top + innerHeight + MARGIN.bottom;
  const sx = scaleFor(plot.x, xRange, left, left + inner);
  const sy = scaleFor(plot.y, yRange, MARGIN.top + innerHeight, MARGIN.top);
  const xTicks = axisTicks(xRange[0], xRange[1], plot.x.scale, Math.max(2, Math.floor(inner / 90)));
  const yTicks = plot.aspect === "equal" ? axisTicks(yRange[0], yRange[1], plot.y.scale, Math.max(2, Math.floor(innerHeight / 60))) : yTicksRaw;
  const visible = (key: string) => !hidden.has(key);
  const paths = plot.curves.map((curve) => {
    const segments: PlotPoint[][] = [[]];
    for (const point of sampleCurve(curve, xRange, plot.x.scale)) {
      const py = point && !(plot.y.scale === "log" && point.y <= 0) && !(plot.x.scale === "log" && point.x <= 0) ? sy.forward(point.y) : NaN;
      if (!point || !Number.isFinite(py) || Math.abs(py) > 1e5) {
        if (segments[segments.length - 1].length) segments.push([]);
        continue;
      }
      segments[segments.length - 1].push({ x: sx.forward(point.x), y: py });
    }
    return segments.filter((segment) => segment.length > 1).map((segment) => linePath(segment)).join("");
  });
  const peaks = plot.curves.map((curve) => (curve.kind === "function" && curve.peak ? peakOf(curve, xRange, plot.x.scale) : null));
  const inside = (px: number, py: number) => px >= left - 0.5 && px <= left + inner + 0.5 && py >= MARGIN.top - 0.5 && py <= MARGIN.top + innerHeight + 0.5;

  /* The readout at the pointer: every visible function at its x, else the nearest point of a series or parametric curve. */
  let readout: { x: number; y: number; title?: string; rows: TooltipRow[]; dots: { x: number; y: number; hue: ChartHue }[] } | null = null;
  if (pointer && inside(pointer.x, pointer.y)) {
    const xValue = sx.inverse(pointer.x);
    const rows: TooltipRow[] = [];
    const dots: { x: number; y: number; hue: ChartHue }[] = [];
    plot.curves.forEach((curve, index) => {
      const item = items[index];
      if (curve.kind !== "function" || !visible(item.key)) return;
      if (curve.domain && (xValue < curve.domain[0] || xValue > curve.domain[1])) return;
      const yValue = curve.f(xValue);
      if (!Number.isFinite(yValue)) return;
      rows.push({ key: item.key, label: item.label, value: `${formatQuantity(yValue)}${plot.y.unit ? ` ${plot.y.unit}` : ""}`, hue: item.hue, mark: "line" });
      const py = sy.forward(yValue);
      if (inside(pointer.x, py)) dots.push({ x: pointer.x, y: py, hue: item.hue });
    });
    let nearest: { d: number; point: PlotPoint; item: Item } | null = null;
    const consider = (point: PlotPoint, item: Item) => {
      const d = Math.hypot(sx.forward(point.x) - pointer.x, sy.forward(point.y) - pointer.y);
      if (d < 22 && (!nearest || d < nearest.d)) nearest = { d, point, item };
    };
    plot.series.forEach((series, index) => {
      const item = items[plot.curves.length + index];
      if (visible(item.key)) series.points.forEach((point) => consider(point, item));
    });
    plot.curves.forEach((curve, index) => {
      if (curve.kind === "parametric" && visible(items[index].key)) for (const point of sampleCurve(curve, xRange, "linear", 240)) if (point) consider(point, items[index]);
    });
    const near = nearest as { d: number; point: PlotPoint; item: Item } | null;
    if (near && rows.length === 0) {
      const px = sx.forward(near.point.x);
      const py = sy.forward(near.point.y);
      readout = {
        x: px,
        y: py,
        title: near.point.name ?? near.item.label,
        rows: [
          { key: "x", label: plot.x.label ?? "x", value: `${formatQuantity(near.point.x)}${plot.x.unit ? ` ${plot.x.unit}` : ""}`, hue: near.item.hue, mark: "dot" },
          { key: "y", label: plot.y.label ?? "y", value: `${formatQuantity(near.point.y)}${plot.y.unit ? ` ${plot.y.unit}` : ""}`, hue: near.item.hue, mark: "dot" },
        ],
        dots: [{ x: px, y: py, hue: near.item.hue }],
      };
    } else if (rows.length) readout = { x: pointer.x, y: pointer.y, title: `${plot.x.label ?? "x"} ${formatQuantity(xValue)}${plot.x.unit ? ` ${plot.x.unit}` : ""}`, rows, dots };
  }

  /* Names beside data points, each on the first side (right, left, above, below) where it overlaps no name already placed and no other point, so neighbouring stars stay legible; a name with no free side is left to the readout. */
  const pointLabels: { x: number; y: number; text: string; anchor: "start" | "end" | "middle" }[] = [];
  const taken: { x1: number; y1: number; x2: number; y2: number }[] = [];
  const dots = plot.series.flatMap((series, index) => (visible(items[plot.curves.length + index].key) ? series.points.map((point) => ({ x: sx.forward(point.x), y: sy.forward(point.y) })) : []));
  const clear = (box: { x1: number; y1: number; x2: number; y2: number }, own: { x: number; y: number }) =>
    box.x1 >= left && box.x2 <= left + inner && box.y1 >= MARGIN.top && box.y2 <= MARGIN.top + innerHeight && taken.every((other) => box.x2 < other.x1 || box.x1 > other.x2 || box.y2 < other.y1 || box.y1 > other.y2) && dots.every((dot) => (dot.x === own.x && dot.y === own.y) || dot.x < box.x1 - 4 || dot.x > box.x2 + 4 || dot.y < box.y1 - 4 || dot.y > box.y2 + 4);
  plot.series.forEach((series, index) => {
    if (!visible(items[plot.curves.length + index].key) || series.points.length > 24) return;
    for (const point of series.points) {
      if (!point.name) continue;
      const px = sx.forward(point.x);
      const py = sy.forward(point.y);
      if (!inside(px, py)) continue;
      const w = labelWidth(point.name, 11);
      const options = [
        { x: px + 8, y: py, anchor: "start" as const, box: { x1: px + 7, y1: py - 7, x2: px + 9 + w, y2: py + 7 } },
        { x: px - 8, y: py, anchor: "end" as const, box: { x1: px - 9 - w, y1: py - 7, x2: px - 7, y2: py + 7 } },
        { x: px, y: py - 13, anchor: "middle" as const, box: { x1: px - w / 2 - 1, y1: py - 20, x2: px + w / 2 + 1, y2: py - 6 } },
        { x: px, y: py + 14, anchor: "middle" as const, box: { x1: px - w / 2 - 1, y1: py + 7, x2: px + w / 2 + 1, y2: py + 21 } },
      ];
      const chosen = options.find((option) => clear(option.box, { x: px, y: py }));
      if (!chosen) continue;
      taken.push(chosen.box);
      pointLabels.push({ x: chosen.x, y: chosen.y, text: point.name, anchor: chosen.anchor });
    }
  });

  /* Labels of marks: a vertical line's at the foot of the plot, stacked upward when two would overlap; a horizontal line's at the end of its line. */
  const markLabels: { x: number; y: number; text: string; anchor: "start" | "end" }[] = [];
  const markBoxes: { x1: number; x2: number; y: number }[] = [];
  for (const mark of plot.marks) {
    if (!mark.label) continue;
    if (mark.x !== undefined) {
      const x = sx.forward(mark.x) + 5;
      const width = labelWidth(mark.label, 11);
      const end = x + width > left + inner;
      const x1 = end ? x - 10 - width : x;
      let y = mark.y !== undefined ? sy.forward(mark.y) - 8 : MARGIN.top + innerHeight - 8;
      while (markBoxes.some((box) => box.y === y && !(x1 + width < box.x1 || x1 > box.x2))) y -= 14;
      markBoxes.push({ x1, x2: x1 + width, y });
      markLabels.push({ x: end ? x - 10 : x, y, text: mark.label, anchor: end ? "end" : "start" });
    } else if (mark.y !== undefined) markLabels.push({ x: left + inner - 4, y: sy.forward(mark.y) - 5, text: mark.label, anchor: "end" });
  }

  const move = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setPointer({ x: ((event.clientX - box.left) / box.width) * width, y: ((event.clientY - box.top) / box.height) * height });
  };
  const keys = (event: KeyboardEvent<SVGSVGElement>) => {
    const step = inner / 48;
    const current = pointer ?? { x: left + inner / 2, y: MARGIN.top + innerHeight / 2 };
    const next = event.key === "ArrowRight" ? current.x + step : event.key === "ArrowLeft" ? current.x - step : event.key === "Home" ? left : event.key === "End" ? left + inner : null;
    if (event.key === "Escape") setPointer(null);
    if (next === null) return;
    event.preventDefault();
    setPointer({ x: Math.min(left + inner, Math.max(left, next)), y: current.y });
  };

  const xTitle = axisTitle(plot.x, "x");
  const yTitle = axisTitle(plot.y, "y");
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        className="block touch-pan-y outline-none rounded-(--radius-inset)"
        role="img"
        tabIndex={0}
        aria-label={`${plot.title ?? "Plot"}: ${yTitle} against ${xTitle}. Use the arrow keys to read values.`}
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={() => setPointer(null)}
        onKeyDown={keys}
        onFocus={() => setPointer((current) => current ?? { x: left + inner / 2, y: MARGIN.top + innerHeight / 2 })}
        onBlur={() => setPointer(null)}
      >
        <defs>
          <clipPath id={clip}>
            <rect x={left} y={MARGIN.top} width={inner} height={innerHeight} />
          </clipPath>
        </defs>
        {yTicks.map((tick) => (
          <g key={`y${tick}`}>
            <line x1={left} x2={left + inner} y1={sy.forward(tick)} y2={sy.forward(tick)} className={chartGridline} />
            <text x={left - 8} y={sy.forward(tick)} dy="0.32em" textAnchor="end" className={chartTick}>
              {formatQuantity(tick, 3)}
            </text>
          </g>
        ))}
        {xTicks.map((tick) => (
          <g key={`x${tick}`}>
            <line x1={sx.forward(tick)} x2={sx.forward(tick)} y1={MARGIN.top} y2={MARGIN.top + innerHeight} className={chartGridline} />
            <text x={sx.forward(tick)} y={MARGIN.top + innerHeight + 16} textAnchor="middle" className={chartTick}>
              {formatQuantity(tick, 3)}
            </text>
          </g>
        ))}
        <line x1={left} x2={left + inner} y1={MARGIN.top + innerHeight} y2={MARGIN.top + innerHeight} className={chartBaseline} />
        <line x1={left} x2={left} y1={MARGIN.top} y2={MARGIN.top + innerHeight} className={chartBaseline} />
        <text x={left + inner} y={height - 6} textAnchor="end" className={chartAxisTitle}>
          {xTitle}
          {plot.x.reverse ? " (decreasing)" : ""}
        </text>
        <text x={left} y={MARGIN.top - 10} textAnchor="start" className={chartAxisTitle}>
          {yTitle}
        </text>
        <g clipPath={`url(#${clip})`}>
          {plot.marks.map((mark, index) =>
            mark.x !== undefined && mark.y === undefined ? (
              <line key={index} x1={sx.forward(mark.x)} x2={sx.forward(mark.x)} y1={MARGIN.top} y2={MARGIN.top + innerHeight} className="stroke-(--chart-reference) [stroke-width:1] [stroke-dasharray:4_4]" />
            ) : mark.y !== undefined && mark.x === undefined ? (
              <line key={index} x1={left} x2={left + inner} y1={sy.forward(mark.y)} y2={sy.forward(mark.y)} className="stroke-(--chart-reference) [stroke-width:1] [stroke-dasharray:4_4]" />
            ) : mark.x !== undefined && mark.y !== undefined ? (
              <circle key={index} cx={sx.forward(mark.x)} cy={sy.forward(mark.y)} r={4.5} className="fill-foreground stroke-(--chart-surface) [stroke-width:2]" />
            ) : null,
          )}
          {plot.curves.map((curve, index) =>
            visible(items[index].key) ? <path key={items[index].key} d={paths[index]} data-hue={items[index].hue} className={chartLine} strokeDasharray={curve.dashed ? "6 5" : undefined} /> : null,
          )}
          {plot.series.map((series, index) => {
            const item = items[plot.curves.length + index];
            if (!visible(item.key)) return null;
            const points = series.points.filter((point) => (plot.x.scale === "linear" || point.x > 0) && (plot.y.scale === "linear" || point.y > 0)).map((point) => ({ ...point, px: sx.forward(point.x), py: sy.forward(point.y) }));
            return (
              <g key={item.key} data-hue={item.hue}>
                {series.style === "line" && <path d={linePath(points.map((point) => ({ x: point.px, y: point.py })))} className={chartLine} />}
                {points.map((point, at) => (
                  <circle key={at} cx={point.px} cy={point.py} r={series.style === "line" ? 3 : 4.5} className={chartDot} />
                ))}
              </g>
            );
          })}
        </g>
        {pointLabels.map((label, index) => (
          <text key={`label-${index}`} x={label.x} y={label.y} dy="0.32em" textAnchor={label.anchor} className="fill-foreground type-micro [paint-order:stroke] stroke-(--chart-surface) [stroke-width:3px] [stroke-linejoin:round]">
            {label.text}
          </text>
        ))}
        {markLabels.map((label, index) => (
          <text key={`mark-${index}`} x={label.x} y={label.y} textAnchor={label.anchor} className="fill-muted-foreground type-micro [paint-order:stroke] stroke-(--chart-surface) [stroke-width:3px]">
            {label.text}
          </text>
        ))}
        {peaks.map((peak, index) => {
          if (!peak || !visible(items[index].key)) return null;
          const px = sx.forward(peak.x);
          const py = sy.forward(peak.y);
          if (!inside(px, py)) return null;
          return (
            <g key={`peak-${index}`} data-hue={items[index].hue}>
              <circle cx={px} cy={py} r={4} className={chartDot} />
              <text x={px} y={py - 9} textAnchor="middle" className="fill-foreground type-micro tabular-nums [paint-order:stroke] stroke-(--chart-surface) [stroke-width:3px] [stroke-linejoin:round]">
                {formatQuantity(peak.x, 4)}
                {plot.x.unit ? ` ${plot.x.unit}` : ""}
              </text>
            </g>
          );
        })}
        {readout && (
          <g aria-hidden="true">
            {readout.rows.length > 0 && readout.rows[0].key !== "x" && <line x1={readout.x} x2={readout.x} y1={MARGIN.top} y2={MARGIN.top + innerHeight} className="stroke-(--chart-crosshair) [stroke-width:1]" />}
            {readout.dots.map((dot, index) => (
              <circle key={index} cx={dot.x} cy={dot.y} r={4.5} data-hue={dot.hue} className={chartDot} />
            ))}
          </g>
        )}
      </svg>
      {readout && <ChartTooltip x={readout.x} y={readout.y} width={width} height={height} title={readout.title} rows={readout.rows} />}
    </div>
  );
}

function tableOf(plot: Plot, items: Item[], ranges: { x: [number, number] }): ChartTableData {
  const functions = plot.curves.map((curve, index) => ({ curve, item: items[index] })).filter((entry): entry is { curve: PlotFunction; item: Item } => entry.curve.kind === "function");
  const unit = (axis: PlotAxis) => (axis.unit ? ` (${axis.unit})` : "");
  if (functions.length) {
    const xs = sampleAxis(ranges.x[0], ranges.x[1], plot.x.scale, 10);
    return { index: `${plot.x.label ?? "x"}${unit(plot.x)}`, columns: functions.map((entry) => entry.item.label), rows: xs.map((x) => ({ label: formatQuantity(x), cells: functions.map((entry) => formatQuantity(entry.curve.f(x))) })) };
  }
  const rows = plot.series.flatMap((series) => series.points.map((point, at) => ({ label: point.name ?? `${series.label} ${at + 1}`, cells: [formatQuantity(point.x), formatQuantity(point.y)] })));
  return { index: "Point", columns: [`${plot.x.label ?? "x"}${unit(plot.x)}`, `${plot.y.label ?? "y"}${unit(plot.y)}`], rows };
}

export function PlotArtifact({ content }: { content: string }) {
  const parsed = useMemo(() => parsePlot(content), [content]);
  const [hidden, toggle] = useHiddenSeries();
  const ranges = useMemo(() => (parsed.ok ? plotRanges(parsed.value) : null), [parsed]);
  if (!parsed.ok || !ranges) return <ArtifactFailure title="Plot" message={parsed.ok ? "The plot's range could not be worked out." : parsed.message} source={content} hint='A plot is one JSON object: "x" and "y" axes, "constants", and "curves" ({"label", "y": a formula in x}), "parametric" ({"x", "y" in t, "t": [from, to]}), or "series" ({"label", "points": [[x, y]]}).' />;
  const plot = parsed.value;
  const items: Item[] = [
    ...plot.curves.map((curve, index) => ({ key: `c${index}`, label: curve.label, hue: hueOf({ hue: curve.hue }, index), kind: curve.kind === "function" ? ("curve" as const) : ("parametric" as const) })),
    ...plot.series.map((series, index) => ({ key: `s${index}`, label: series.label, hue: hueOf({ hue: series.hue }, plot.curves.length + index), kind: "series" as const })),
  ];
  const legend: LegendEntry[] = items.map((item) => ({ key: item.key, label: item.label, hue: item.hue, mark: item.kind === "series" ? "dot" : "line" }));
  const title = plot.title ?? "Plot";
  return (
    <ArtifactFrame title={title} source={content} copyLabel="Copy plot source" expandable>
      <div className="bg-background px-3 pb-3 pt-2.5">
        <ChartFrame title={title} hideTitle legend={{ entries: legend, hidden, onToggle: (key) => toggle(key, items.map((item) => item.key)) }} table={tableOf(plot, items, ranges)} minHeight={260}>
          {({ width }) => <PlotCanvas plot={plot} items={items} hidden={hidden} width={width} ranges={ranges} />}
        </ChartFrame>
      </div>
      {plot.readouts.length > 0 && (
        <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-1 border-t border-t-line px-3 py-2.5 @min-[480px]/artifact:grid-cols-2">
          {plot.readouts.map((readout, index) => (
            <div key={index} className="flex min-w-0 items-baseline justify-between gap-3">
              <dt className="min-w-0 type-small text-muted-foreground">{readout.label}</dt>
              <dd className="m-0 shrink-0 type-small font-medium tabular-nums">
                {formatQuantity(readout.value, readout.digits)}
                {readout.unit ? ` ${readout.unit}` : ""}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <Provenance>Computed in your browser from the formulas and constants in the answer{plot.curves.some((curve) => curve.kind === "function" && curve.peak) ? "; each marked maximum is found numerically" : ""}.</Provenance>
    </ArtifactFrame>
  );
}
